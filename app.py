import os
import json
import re
import random
import logging
import io
import requests
from pypdf import PdfReader
from bs4 import BeautifulSoup
from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv
from google import genai
from google.genai import types

from cost_finals_data import COST_FINALS_CHAPTERS, COST_FINALS_CHAPTER_ORDER

# 1. 로깅 및 환경 설정
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
load_dotenv()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
PORT = int(os.getenv("PORT", 5002))

if not GEMINI_API_KEY:
    logging.warning("⚠️ GEMINI_API_KEY가 .env 파일에 설정되지 않았습니다.")

# 2. Flask 및 Gemini 클라이언트 초기화
app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 100 * 1024 * 1024  # 최대 100MB 업로드 허용
client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None

ALL_COST_FINALS_QUIZZES = []
for _ck in COST_FINALS_CHAPTER_ORDER:
    ALL_COST_FINALS_QUIZZES.extend(COST_FINALS_CHAPTERS[_ck]["quizzes"])


@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return response


def clean_json_response(raw_text: str) -> dict:
    """Gemini 응답에서 마크다운 코드 블록, 후행 쉼표, 이스케이프 오류 등을 복구하여 완벽한 JSON 딕셔너리로 안전하게 파싱"""
    text = (raw_text or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)

    try:
        return json.loads(text)
    except Exception as e1:
        logging.warning(f"⚠️ 1차 표준 JSON 파싱 실패 ({e1}), 복구 알고리즘 시작...")

    candidate = text
    match = re.search(r"(\{.*\})", text, re.DOTALL)
    if match:
        candidate = match.group(1)

    try:
        sanitized = re.sub(r",\s*([\]}])", r"\1", candidate)
        return json.loads(sanitized)
    except Exception as e2:
        logging.warning(f"⚠️ 2차 후행 쉼표 정제 실패 ({e2}), json_repair 복구 시도...")

    try:
        from json_repair import repair_json
        repaired = repair_json(candidate, return_objects=True)
        if isinstance(repaired, dict):
            return repaired
        elif isinstance(repaired, list) and len(repaired) > 0 and isinstance(repaired[0], dict):
            return {"questions": repaired}
    except Exception as e3:
        logging.error(f"❌ json_repair 복구 실패: {e3}")

    from json_repair import repair_json
    final_res = repair_json(text, return_objects=True)
    if isinstance(final_res, dict):
        return final_res
    elif isinstance(final_res, list):
        return {"questions": final_res}

    raise ValueError(f"JSON 구조를 복구할 수 없습니다: {text[:200]}...")


# 3. 라우트 정의
@app.route("/")
def index():
    return render_template("index.html")


@app.route("/health")
def health():
    return jsonify({
        "status": "ok",
        "api_key_configured": bool(GEMINI_API_KEY),
        "model": GEMINI_MODEL
    })


@app.route("/api/extract-pdf", methods=["POST"])
def extract_pdf():
    """업로드된 PDF 파일에서 텍스트를 추출하여 반환"""
    if "file" not in request.files:
        return jsonify({"success": False, "error": "업로드된 파일이 없습니다."}), 400

    file = request.files["file"]
    if file.filename == "":
        return jsonify({"success": False, "error": "선택된 파일이 없습니다."}), 400

    if not file.filename.lower().endswith(".pdf"):
        return jsonify({"success": False, "error": "PDF 파일만 업로드할 수 있습니다."}), 400

    try:
        reader = PdfReader(io.BytesIO(file.read()))
        total_pages = len(reader.pages)

        start_page = int(request.form.get("start_page", 1))
        end_page = int(request.form.get("end_page", total_pages))
        start_idx = max(0, start_page - 1)
        end_idx = min(total_pages, max(start_idx + 1, end_page))

        extracted_text = []
        for idx in range(start_idx, end_idx):
            page = reader.pages[idx]
            page_text = page.extract_text() or ""
            cleaned = page_text.strip()
            if cleaned:
                extracted_text.append(f"--- [페이지 {idx + 1}] ---\n{cleaned}")

        full_text = "\n\n".join(extracted_text)
        if not full_text.strip():
            return jsonify({
                "success": False,
                "error": "PDF에서 텍스트를 추출할 수 없습니다. (스캔된 이미지 전용 PDF일 수 있습니다)"
            }), 400

        logging.info(f"📄 PDF 텍스트 추출 완료: {file.filename} (범위: {start_idx+1}~{end_idx}p / 총 {total_pages}p, {len(full_text)}자)")
        return jsonify({
            "success": True,
            "filename": file.filename,
            "total_pages": total_pages,
            "extracted_range": f"{start_idx+1}~{end_idx}페이지",
            "extracted_length": len(full_text),
            "text": full_text
        })

    except Exception as e:
        logging.error(f"❌ PDF 추출 오류: {e}")
        return jsonify({"success": False, "error": f"PDF 분석 중 오류가 발생했습니다: {str(e)}"}), 500


@app.route("/api/load-preset", methods=["POST"])
def load_preset():
    """원가회계 기말고사 (6장 기초 + 7~11장 시험범위) 선택 챕터별 핵심 강의요약 및 실전 퀴즈·기출연습문제 세팅"""
    data = request.get_json() or {}
    selected_weeks = data.get("weeks", [])

    all_keys = list(COST_FINALS_CHAPTER_ORDER)
    valid_keys = [w.strip() for w in selected_weeks if isinstance(w, str) and w.strip() in COST_FINALS_CHAPTERS]

    if not valid_keys or "all" in [str(w).strip() for w in selected_weeks]:
        target_keys = all_keys
        week_label = "6~11장 전범위 (6장 기초+7~11장 시험범위)"
    else:
        target_keys = [w for w in all_keys if w in valid_keys]
        if target_keys == ["7장", "8장", "9장", "10장", "11장"]:
            week_label = "7~11장 시험범위 전체"
        else:
            week_label = ", ".join(target_keys)

    notes_blocks = []
    quiz_blocks = []
    week_notes_list = []
    instant_questions = []
    quiz_idx = 1

    for wk in target_keys:
        wdata = COST_FINALS_CHAPTERS[wk]
        notes_blocks.append(wdata["lecture_notes"])
        week_notes_list.append({
            "week": wk,
            "title": wdata["title"],
            "lecture_notes": wdata["lecture_notes"],
            "quiz_count": len(wdata["quizzes"])
        })
        for q in wdata["quizzes"]:
            opt_str = "\n".join([f"  {i+1}. {opt}" for i, opt in enumerate(q["options"])])
            block = (
                f"[원가회계 기말고사 실전문제 {quiz_idx}] ({wk})\n"
                f"문제: {q['question']}\n"
                f"선택지:\n{opt_str}\n"
                f"[검증된 정답 및 해설]: {q['answer']}"
            )
            quiz_blocks.append(block)

            formatted_opts = [f"{i+1}. {opt}" for i, opt in enumerate(q["options"])]
            m_ans = re.search(r"정답\s*(\d+)번", q["answer"])
            ans_idx = int(m_ans.group(1)) - 1 if m_ans else 0
            if ans_idx < 0 or ans_idx >= len(formatted_opts):
                ans_idx = 0

            instant_questions.append({
                "id": quiz_idx,
                "type": "multiple_choice",
                "question": q["question"],
                "code_snippet": "",
                "options": formatted_opts,
                "correct_answer": formatted_opts[ans_idx],
                "explanation": q["answer"],
                "keywords": [],
                "source_tag": q.get("source_tag") or f"{wk} 실전 기출/예상",
                "difficulty": "실전 기출"
            })
            quiz_idx += 1

    full_notes = "\n\n========================================\n\n".join(notes_blocks)
    full_quizzes = "\n\n".join(quiz_blocks)

    instant_exam = {
        "exam_title": f"원가회계 기말고사 [{week_label}] Dongwonlab + 기출 연습문제 ({len(instant_questions)}문항)",
        "subject": f"원가회계 기말고사 ({week_label})",
        "total_questions": len(instant_questions),
        "time_limit_minutes": 0,
        "questions": instant_questions
    }

    logging.info(f"📚 원가회계 기말고사 프리셋 로드 완료: {week_label} ({quiz_idx - 1}문항)")
    return jsonify({
        "success": True,
        "selected_weeks": target_keys,
        "week_label": week_label,
        "quiz_count": quiz_idx - 1,
        "subject": f"원가회계 기말고사 ({week_label})",
        "title": f"원가회계 기말고사 핵심요약 & 실전 족보 [{week_label}]",
        "lecture_notes": full_notes,
        "practice_problems": full_quizzes,
        "week_notes_list": week_notes_list,
        "instant_exam": instant_exam
    })


def _extract_gemini_share_chat(url: str, headers: dict):
    """share.gemini.google 또는 gemini.google.com/share/<id> 공개 링크에서 전체 대화 추출"""
    resp = requests.get(url, headers=headers, timeout=10, allow_redirects=True)
    resp.raise_for_status()
    final_url = resp.url
    m = re.search(r"/share/([a-zA-Z0-9_-]+)", final_url)
    if not m:
        return None
    share_id = m.group(1)

    rpc_url = f"https://gemini.google.com/_/BardChatUi/data/batchexecute?rpcids=ujx1Bf&source-path=%2Fshare%2F{share_id}&hl=ko&rt=c"
    payload = {
        "f.req": json.dumps([[["ujx1Bf", json.dumps([None, share_id]), None, "generic"]]])
    }
    rpc_headers = {
        **headers,
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        "Origin": "https://gemini.google.com",
        "Referer": final_url,
    }
    rpc_resp = requests.post(rpc_url, data=payload, headers=rpc_headers, timeout=12)
    rpc_resp.raise_for_status()

    turns_text = []
    for line in rpc_resp.text.splitlines():
        if '"wrb.fr","ujx1Bf"' in line:
            arr = json.loads(line)
            inner = json.loads(arr[0][2])
            turns = inner[0][1] if (inner and inner[0] and len(inner[0]) > 1) else []
            for idx, turn in enumerate(turns, 1):
                user_prompt = ""
                try:
                    user_prompt = turn[2][0][0] or ""
                except Exception:
                    pass
                model_reply = ""
                try:
                    model_reply = turn[3][0][0][1][0] or ""
                    model_reply = re.sub(r"\[cite:\s*\d+\]", "", model_reply)
                except Exception:
                    pass
                if user_prompt or model_reply:
                    block = f"=== [질문 {idx}] ===\n{user_prompt if user_prompt else '(문제 이미지 첨부)'}\n\n[제미나이 풀이 및 해설]\n{model_reply}"
                    turns_text.append(block)
            break

    if not turns_text:
        return None
    return {
        "title": f"Gemini 공유 대화 ({share_id}, 총 {len(turns_text)}개 문답)",
        "url": final_url,
        "text": "\n\n".join(turns_text),
    }


@app.route("/api/extract-url", methods=["POST"])
def extract_url():
    """웹페이지 링크(URL)에서 핵심 텍스트를 스크랩하여 추출 (dongwonlab.com 및 Gemini 공유 링크 완벽 지원)"""
    data = request.get_json() or {}
    url = data.get("url", "").strip()

    if not url:
        return jsonify({"success": False, "error": "URL 주소를 입력해 주세요."}), 400

    if not (url.startswith("http://") or url.startswith("https://")):
        url = "https://" + url

    try:
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }

        if "dongwonlab" in url.lower():
            api_resp = requests.get("http://dongwonlab.com/api/courses", headers=headers, timeout=6)
            api_resp.raise_for_status()
            dw_json = api_resp.json()
            dw_quizzes = [q for q in dw_json.get("active_quizzes", []) if q.get("course") == "원가회계"]
            verified_map = {
                re.sub(r"^\[[^\]]+\]\s*", "", vq["question"]).strip(): vq["answer"]
                for vq in ALL_COST_FINALS_QUIZZES
            }
            blocks = []
            for idx, q in enumerate(dw_quizzes, 1):
                q_text = str(q.get("question", "")).strip()
                opts = "\n".join([f"  {i+1}. {o}" for i, o in enumerate(q.get("options", []))])
                verified_ans = verified_map.get(q_text)
                ans_line = f"\n[검증된 정답 및 해설]: {verified_ans}" if verified_ans else ""
                blocks.append(f"[dongwonlab 원가회계 {idx}] ({q.get('session')})\n문제: {q_text}\n선택지:\n{opts}{ans_line}")
            if blocks:
                return jsonify({
                    "success": True,
                    "title": f"dongwonlab.com 원가회계 실시간 퀴즈 ({len(blocks)}문항)",
                    "url": "http://dongwonlab.com",
                    "text": "\n\n".join(blocks),
                    "is_dongwonlab": True,
                })

        if "share.gemini.google" in url or "gemini.google.com/share" in url:
            gemini_data = _extract_gemini_share_chat(url, headers)
            if gemini_data:
                return jsonify({
                    "success": True,
                    "title": gemini_data["title"],
                    "url": gemini_data["url"],
                    "text": gemini_data["text"],
                })

        resp = requests.get(url, headers=headers, timeout=10)
        resp.raise_for_status()

        resp.encoding = resp.apparent_encoding or "utf-8"
        soup = BeautifulSoup(resp.text, "html.parser")
        for tag in soup(["script", "style", "nav", "footer", "header", "noscript", "iframe"]):
            tag.decompose()

        title = soup.title.string.strip() if soup.title and soup.title.string else "웹페이지 본문"
        text = soup.get_text(separator="\n")
        lines = [line.strip() for line in text.splitlines() if line.strip()]
        clean_text = "\n".join(lines)

        if len(clean_text) > 30000:
            clean_text = clean_text[:30000] + "\n...(이하 생략)"

        if len(clean_text) < 50:
            return jsonify({
                "success": False,
                "error": "해당 웹페이지에서 충분한 텍스트 내용을 가져오지 못했습니다. 로그인이 필요한 페이지인지 확인해 주세요."
            }), 400

        return jsonify({
            "success": True,
            "title": title,
            "url": url,
            "text": clean_text
        })

    except requests.exceptions.Timeout:
        return jsonify({"success": False, "error": "해당 링크의 응답 시간이 초과되었습니다 (Timeout)."}), 408
    except requests.exceptions.RequestException as e:
        return jsonify({"success": False, "error": f"웹페이지를 불러올 수 없습니다: {str(e)}"}), 400
    except Exception as e:
        return jsonify({"success": False, "error": f"웹페이지 분석 중 오류: {str(e)}"}), 500


@app.route("/api/generate", methods=["POST"])
def generate_exam():
    if not client:
        return jsonify({"success": False, "error": "Gemini API 키가 서버에 설정되지 않았습니다."}), 500

    try:
        data = request.get_json() or {}
        lecture_notes = data.get("lecture_notes", "").strip()
        practice_problems = data.get("practice_problems", "").strip()
        subject_name = data.get("subject_name", "원가회계 기말고사 대비").strip() or "원가회계 기말고사 대비"
        mode = data.get("mode", "hit_focus")
        question_count = max(1, min(50, int(data.get("question_count", 10))))

        time_limit_raw = data.get("time_limit_minutes", None)
        if time_limit_raw is not None and str(time_limit_raw).isdigit():
            time_limit_minutes = int(time_limit_raw)
        else:
            time_limit_minutes = max(10, question_count * 2)

        question_types = data.get("question_types", "mix")
        difficulty = data.get("difficulty", "hard")

        if not lecture_notes and not practice_problems:
            return jsonify({"success": False, "error": "강의 자료 내용이나 예상 연습문제를 하나 이상 입력해 주세요."}), 400

        logging.info(f"📝 시험 생성 요청: 과목={subject_name}, 모드={mode}, 난이도={difficulty}, 문항수={question_count}")

        # 정답 번호 쏠림(1번 편향) 원천 차단: Python이 사전에 1~4번을 균등 무작위 배정
        base_slots = [1, 2, 3, 4] * ((question_count // 4) + 1)
        target_slots = base_slots[:question_count]
        random.shuffle(target_slots)
        slot_guide = ", ".join([f"Q{i+1}→{num}번" for i, num in enumerate(target_slots)])

        prompt = f"""
[Role & Context]
너는 공인회계사·세무사 출신의 원가관리회계 대학교수다.
입력된 원가회계 강의안(6장 종합원가, 7장 공손·공정별·조별·혼합·등급별, 8장 결합원가, 9장 부문별, 10장 ABC·TDABC, 11장 표준원가)과 실전 기출 연습문제·Dongwonlab 퀴즈만을 바탕으로 학술적·계산 오류가 전혀 없는 실전 기말고사 모의고사 {question_count}문항을 생성하라.

[Strict Rules & 원가회계 기말고사 특화 지침]
1. 모든 계산 문제(완성품환산량, 정상/비정상공손, 분리점판매가치/NRV/균등이익률법, 직접/단계/상호/이중배부율법, ABC/TDABC, 표준원가 8대 차이분석)는 입력된 연습문제·예제 수치와 검산된 정답을 정확히 반영하고, 반드시 `[단계별 계산 풀이] 1단계: ... -> 2단계: ... -> 따라서 최종 정답: ...`으로 검산 과정을 제시하라.
2. 말문제 오답 선지를 만들 때는 교수님이 즐겨 쓰는 핵심 함정을 사용하라:
   - 6장: 가중평균 EUP - 선입선출 EUP = 기초재공품 환산량 / 원가 상승 시 FIFO가 매출총이익·법인세 더 큼
   - 7장: 공정 종료 시점 검사 시 기말재공품은 정상공손 미부담 / 혼합원가계산은 DM 개별 + 가공원가 종합 / 전공정원가 완성도는 항상 100%
   - 8장: 순실현가치법은 분리점 판매가격 불필요 / 추가가공 의사결정에 결합원가는 매몰원가 / 부산물 생산시점법은 NRV만큼 결합원가 차감 / 작업폐물은 NRV(-)
   - 9장: 어느 배부법이든 지원부문 배부 총액은 동일 / 단계배부법은 순서에 따라 결과 변동 / 이중배부율법은 고정=최대사용가능량, 변동=실제사용량
   - 10장: ABC도 2단계 배부 / 배치수준 원가는 배치 횟수에 비례(생산량 배부 시 대량 과대·소량 과소) / TDABC는 실질처리능력 기준이며 미사용 처리능력 원가를 명시 분리
   - 11장: 가격차이+수량차이 = 변동예산차이(고정예산차이 X) / 고정OH 능률차이는 항상 0 / 조업도차이는 기준조업도에 따라 변동 / 유리한 차이도 원인 확인 필수
3. ★[정답 번호 1번 쏠림 금지 — 필수 배정표 준수]★:
   - 특히 '옳은 것은?' 유형에서 정답을 1번에 몰아넣는 편향을 절대 금지한다!
   - 아래의 균등 무작위 배정표에 따라 각 객관식 문항의 정답 보기를 해당 번호에 배치하라 (단, 기존 기출문제를 원문 그대로 출제하는 경우 제외):
     {slot_guide}
4. ★[Dongwonlab 퀴즈 원문 100% 유지 필수]★: 입력 데이터에 포함된 Dongwonlab 퀴즈를 출제할 때는 질문과 1~4번 선지 문구를 단 한 글자도 임의로 변형·각색하지 말고 원문과 검증된 정답 그대로 출제하라!
5. 문제 생성 후, 스스로 각 선지(1번~4번)의 계산과 정·오답을 재검증하여 오류가 없도록 출력하라.

[입력된 과목명]
{subject_name}

[출제 모드]
- {"🎯 족보 적중 모드: [입력 데이터 2]의 기출 연습문제·Dongwonlab 퀴즈와 [입력 데이터 1]의 핵심 예제를 최우선으로 출제하세요!" if mode == "hit_focus" else "📚 개념 심화 모드: [입력 데이터 1] 전 범위의 세부 말문제 포인트와 계산 예제를 골고루 조합하여 응용·심화 문제까지 출제하세요."}

[문항 유형 요구사항]
- 요청 유형: {question_types}
- {"객관식(4지선다)을 중심으로 출제하되 핵심 용어를 묻는 주관식 단답형을 일부 포함하세요." if question_types == "mix" else ("모든 문제를 4지선다 객관식으로 출제하세요." if question_types == "multiple_choice" else "모든 문제를 주관식 단답형으로 출제하세요.")}

[입력 데이터 1: 원가회계 강의 자료 및 챕터별 핵심 요약]
{lecture_notes if lecture_notes else "(입력 없음)"}

[입력 데이터 2: Dongwonlab 퀴즈 & 기출 연습문제]
{practice_problems if practice_problems else "(입력 없음)"}

[출제 규칙]
1. 객관식(multiple_choice): options는 4개의 명확한 보기(["1. ...", "2. ...", "3. ...", "4. ..."]), correct_answer는 위 배정표에 맞춰 배치된 정답 보기 문자열과 정확히 일치.
2. 주관식(subjective): options는 [], keywords에 핵심 키워드 2~4개.
3. explanation은 반드시 options와 correct_answer보다 먼저 작성하여 계산과 정·오답 설계를 완료한 뒤 보기를 출력하세요.

반드시 아래 순수 JSON 형식으로만 응답하세요:
{{
  "exam_title": "{subject_name} 실전 모의고사",
  "subject": "{subject_name}",
  "total_questions": {question_count},
  "time_limit_minutes": {time_limit_minutes},
  "questions": [
    {{
      "id": 1,
      "type": "multiple_choice",
      "question": "문제 내용...",
      "code_snippet": "",
      "explanation": "[선지 분석 및 정답 도출] ...",
      "options": ["1. 보기1", "2. 보기2", "3. 보기3", "4. 보기4"],
      "correct_answer": "3. 보기3",
      "keywords": [],
      "source_tag": "8장 결합원가계산",
      "difficulty": "상"
    }}
  ]
}}
"""

        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.25,
                response_mime_type="application/json",
                max_output_tokens=8192
            )
        )

        exam_data = clean_json_response(response.text)

        verified_q_ids = set()
        for q in exam_data.get("questions", []):
            q_title = str(q.get("question", "")).strip()
            core_q = re.sub(r"^\[[^\]]+\]\s*", "", q_title).strip()
            for iq in ALL_COST_FINALS_QUIZZES:
                iq_q = iq["question"].strip()
                core_iq = re.sub(r"^\[[^\]]+\]\s*", "", iq_q).strip()
                if core_iq and core_q and (core_iq in core_q or core_q in core_iq):
                    ans_match = re.search(r"정답\s*([1-5])\s*번", iq["answer"])
                    if ans_match:
                        correct_num = int(ans_match.group(1))
                        formatted_opts = [f"{i+1}. {opt}" for i, opt in enumerate(iq["options"])]
                        if 1 <= correct_num <= len(formatted_opts):
                            q["options"] = formatted_opts
                            q["correct_answer"] = formatted_opts[correct_num - 1]
                            q["explanation"] = f"[검증된 정석 해설] {iq['answer']}"
                            q["source_tag"] = iq.get("source_tag") or f"원가회계 기말 핵심족보 ({iq['session']})"
                            verified_q_ids.add(q.get("id"))
                    break

        for q in exam_data.get("questions", []):
            if q.get("type") == "multiple_choice" and q.get("options"):
                exp_text = str(q.get("explanation", ""))
                cur_ans = str(q.get("correct_answer", "")).strip()
                options = [str(o).strip() for o in q.get("options", [])]
                matches = re.findall(r"(?:최종\s*정답|따라서\s*정답|정답)\s*(?:은|은\s*바로|:|은\s*보기)?\s*([1-5])\s*번", exp_text)
                if matches:
                    declared_num = matches[-1]
                    if not cur_ans.startswith(f"{declared_num}."):
                        for opt in options:
                            if opt.startswith(f"{declared_num}."):
                                q["correct_answer"] = opt
                                break

        # 3차 후처리: AI가 새로 만든 객관식 문항의 정답 번호 쏠림(특히 1번 편향)을 물리적 선지 셔플 + 해설 번호 동시 치환으로 100% 방지
        circled = {1: "①", 2: "②", 3: "③", 4: "④", 5: "⑤"}
        for q_idx, q in enumerate(exam_data.get("questions", [])):
            if q.get("id") in verified_q_ids:
                continue
            if q.get("type") != "multiple_choice":
                continue
            opts = q.get("options") or []
            if len(opts) != 4:
                continue
            cur_ans = str(q.get("correct_answer", "")).strip()
            cur_idx = next((i for i, o in enumerate(opts) if str(o).strip() == cur_ans or str(o).strip()[:2] == cur_ans[:2]), -1)
            if cur_idx < 0:
                continue
            desired_idx = (target_slots[q_idx] - 1) if q_idx < len(target_slots) else random.randint(0, 3)
            if cur_idx == desired_idx:
                continue

            # 기존 선지 텍스트에서 앞의 "1. " 등 번호만 분리한 뒤, 정답을 desired_idx로 이동하고 나머지 3개도 셔플
            stripped = [re.sub(r"^\s*\d+\.\s*", "", str(o).strip()) for o in opts]
            other_indices = [i for i in range(4) if i != cur_idx]
            random.shuffle(other_indices)
            new_order = [None] * 4
            new_order[desired_idx] = cur_idx
            it_other = iter(other_indices)
            for pos in range(4):
                if new_order[pos] is None:
                    new_order[pos] = next(it_other)

            # old_num(1~4) -> new_num(1~4) 매핑 생성
            old_to_new = {old_i + 1: new_i + 1 for new_i, old_i in enumerate(new_order)}
            new_opts = [f"{new_i + 1}. {stripped[old_i]}" for new_i, old_i in enumerate(new_order)]
            q["options"] = new_opts
            q["correct_answer"] = new_opts[desired_idx]

            # 해설 내 '1번~4번' 및 '①~④' 참조를 단일 패스로 원자적 치환
            exp_text = str(q.get("explanation", ""))
            def _remap_num(m):
                tok = m.group(0)
                if tok in ("①", "②", "③", "④"):
                    old_n = "①②③④".index(tok) + 1
                    return circled[old_to_new[old_n]]
                old_n = int(m.group(1))
                return f"{old_to_new[old_n]}번"
            q["explanation"] = re.sub(r"([1-4])번|[①②③④]", _remap_num, exp_text)

        exam_data["time_limit_minutes"] = time_limit_minutes
        exam_data["total_questions"] = len(exam_data.get("questions", []))
        return jsonify({"success": True, "exam": exam_data})

    except Exception as e:
        logging.error(f"❌ 시험 생성 중 오류: {e}")
        return jsonify({"success": False, "error": f"시험 생성 중 오류가 발생했습니다: {str(e)}"}), 500


@app.route("/api/grade", methods=["POST"])
def grade_exam():
    """사용자가 제출한 답안을 채점하고 결과 점수와 학습 진단을 제공"""
    try:
        data = request.get_json() or {}
        questions = data.get("questions", [])
        user_answers = data.get("user_answers", {})
        time_spent_seconds = data.get("time_spent_seconds", 0)

        if not questions:
            return jsonify({"success": False, "error": "채점할 문항 정보가 없습니다."}), 400

        graded_questions = []
        correct_count = 0
        total_questions = len(questions)

        for q in questions:
            qid = str(q.get("id"))
            q_type = q.get("type", "multiple_choice")
            correct_ans = str(q.get("correct_answer", "")).strip()
            user_ans = str(user_answers.get(qid, "")).strip()
            keywords = q.get("keywords", [])

            is_correct = False
            earned_points = 0
            point_per_q = round(100.0 / total_questions, 1)

            if q_type == "multiple_choice":
                if user_ans and (user_ans == correct_ans or user_ans[:2] == correct_ans[:2]):
                    is_correct = True
                    earned_points = point_per_q
                    correct_count += 1
            else:
                norm_user = user_ans.lower().replace(" ", "")
                norm_correct = correct_ans.lower().replace(" ", "")
                if norm_user and (norm_user == norm_correct or any(kw.lower().replace(" ", "") in norm_user for kw in keywords if kw)):
                    is_correct = True
                    earned_points = point_per_q
                    correct_count += 1

            graded_questions.append({
                "id": q.get("id"),
                "type": q_type,
                "question": q.get("question"),
                "code_snippet": q.get("code_snippet", ""),
                "options": q.get("options", []),
                "user_answer": user_ans if user_ans else "(미응답)",
                "correct_answer": correct_ans,
                "is_correct": is_correct,
                "explanation": q.get("explanation", ""),
                "source_tag": q.get("source_tag", ""),
                "difficulty": q.get("difficulty", "보통"),
                "earned_points": earned_points
            })

        score = round((correct_count / total_questions) * 100)

        if score >= 95: grade = "A+"
        elif score >= 90: grade = "A0"
        elif score >= 85: grade = "B+"
        elif score >= 80: grade = "B0"
        elif score >= 75: grade = "C+"
        elif score >= 70: grade = "C0"
        elif score >= 60: grade = "D"
        else: grade = "F"

        wrong_items = [g for g in graded_questions if not g["is_correct"]]
        if not wrong_items:
            ai_prescription = (
                f"🎉 완벽합니다! 총 {total_questions}문항을 모두 맞혀 100점({grade})을 달성하셨습니다. "
                f"원가회계 기말고사 6~11장 핵심 개념과 다단계 계산 응용력이 모두 100점 만점 수준입니다!"
            )
        else:
            weak_tags = []
            for w in wrong_items:
                tag = (w.get("source_tag") or "").strip()
                if tag and tag not in weak_tags:
                    weak_tags.append(tag)
            tag_summary = ", ".join(weak_tags[:4]) if weak_tags else "핵심 개념 및 계산 응용"
            ai_prescription = (
                f"총 {total_questions}문항 중 {correct_count}문항 정답({score}점, {grade} 등급)을 기록하셨습니다! "
                f"집중 보완이 필요한 취약 영역은 [{tag_summary}] 파트(오답 {len(wrong_items)}문항)입니다. "
                f"하단 '오답 노트' 탭에서 틀린 문제의 [단계별 계산 풀이]와 [틀린 선지 해설]을 다시 풀어보세요!"
            )

        return jsonify({
            "success": True,
            "score": score,
            "grade": grade,
            "correct_count": correct_count,
            "wrong_count": total_questions - correct_count,
            "total_questions": total_questions,
            "time_spent_seconds": time_spent_seconds,
            "graded_questions": graded_questions,
            "ai_prescription": ai_prescription
        })

    except Exception as e:
        logging.error(f"❌ 채점 중 오류: {e}")
        return jsonify({"success": False, "error": f"채점 중 오류가 발생했습니다: {str(e)}"}), 500


if __name__ == "__main__":
    logging.info(f"🚀 원가회계 기말고사 실전 마스터 서버 시작: http://127.0.0.1:{PORT}")
    app.run(host="0.0.0.0", port=PORT, debug=True)
