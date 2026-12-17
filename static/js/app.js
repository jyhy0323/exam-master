// ==========================================================================
// 중급회계 기말고사 (9~13주차) 족보 & 실전 모의시험 마스터 Frontend Script
// ==========================================================================

document.addEventListener("DOMContentLoaded", () => {
    // 1. 상태 변수 관리
    let currentExam = null;
    let userAnswers = {};
    let gradedResults = null;
    let timerInterval = null;
    let remainingSeconds = 0;
    let totalExamSeconds = 0;
    let timeSpentSeconds = 0;
    let isUnlimitedTime = false;
    let currentQuizFilter = "all";

    // 2. DOM 요소 캐싱
    const setupView = document.getElementById("setupView");
    const examView = document.getElementById("examView");
    const resultsView = document.getElementById("resultsView");
    const loadingOverlay = document.getElementById("loadingOverlay");
    const loadingTitle = document.getElementById("loadingTitle");
    const loadingDesc = document.getElementById("loadingDesc");

    const setupForm = document.getElementById("setupForm");
    const loadSampleBtn = document.getElementById("loadSampleBtn");
    const quickLmsOnlyBtn = document.getElementById("quickLmsOnlyBtn");
    const quickCalcOnlyBtn = document.getElementById("quickCalcOnlyBtn");
    const quickTheoryOnlyBtn = document.getElementById("quickTheoryOnlyBtn");
    const subjectNameInput = document.getElementById("subjectName");
    const lectureNotesInput = document.getElementById("lectureNotes");
    const practiceProblemsInput = document.getElementById("practiceProblems");

    // 문항 수 및 시험 시간 맞춤 설정 요소
    const customQuestionCountInput = document.getElementById("customQuestionCount");
    const customTimeLimitInput = document.getElementById("customTimeLimit");
    const unlimitedTimeToggle = document.getElementById("unlimitedTimeToggle");
    const timeInputWrapper = document.getElementById("timeInputWrapper");
    const countPresetChips = document.querySelectorAll("#countPresetRow .preset-chip");
    const timePresetChips = document.querySelectorAll("#timePresetRow .preset-chip");
    const timePresetRow = document.getElementById("timePresetRow");
    const timeHintText = document.getElementById("timeHintText");
    const examDifficultySelect = document.getElementById("examDifficulty");

    const questionTypesSelect = document.getElementById("questionTypes");
    const questionTypeHint = document.getElementById("questionTypeHint");
    const modeRadios = document.querySelectorAll('input[name="mode"]');
    const quizFilterBtns = document.querySelectorAll("#quizFilterRow .quiz-filter-btn");

    // PDF 및 URL 퀵 임포트 요소 (강의자료용)
    const pdfFileInput = document.getElementById("pdfFileInput");
    const toggleUrlBtn = document.getElementById("toggleUrlBtn");
    const urlInputRow = document.getElementById("urlInputRow");
    const webUrlInput = document.getElementById("webUrlInput");
    const fetchUrlBtn = document.getElementById("fetchUrlBtn");
    const importStatusPill = document.getElementById("importStatusPill");

    // 중급회계 기말고사 9~13주차 선택 프리셋 및 요약노트 토글 요소
    const loadIaPresetBtn = document.getElementById("loadIaPresetBtn");
    const practiceImportStatusPill = document.getElementById("practiceImportStatusPill");
    const toggleStudyGuideBtn = document.getElementById("toggleStudyGuideBtn");
    const closeStudyGuideBtn = document.getElementById("closeStudyGuideBtn");
    const studyGuidePanel = document.getElementById("studyGuidePanel");

    // 시험 화면 요소
    const examSubjectPill = document.getElementById("examSubjectPill");
    const examTitleText = document.getElementById("examTitleText");
    const timerBox = document.getElementById("timerBox");
    const timerDisplay = document.getElementById("timerDisplay");
    const timerLabel = document.getElementById("timerLabel");
    const answeredProgressText = document.getElementById("answeredProgressText");
    const examProgressBar = document.getElementById("examProgressBar");
    const questionsContainer = document.getElementById("questionsContainer");
    const submitExamBtn = document.getElementById("submitExamBtn");
    const quitExamBtn = document.getElementById("quitExamBtn");

    // 결과 화면 요소
    const finalScore = document.getElementById("finalScore");
    const gradeBadge = document.getElementById("gradeBadge");
    const scoreStatsText = document.getElementById("scoreStatsText");
    const aiPrescriptionContent = document.getElementById("aiPrescriptionContent");
    const gradedReviewList = document.getElementById("gradedReviewList");
    const countAll = document.getElementById("countAll");
    const countWrong = document.getElementById("countWrong");
    const countCorrect = document.getElementById("countCorrect");
    const retryWrongOnlyBtn = document.getElementById("retryWrongOnlyBtn");
    const newExamBtn = document.getElementById("newExamBtn");
    const printExamBtn = document.getElementById("printExamBtn");
    const filterTabs = document.querySelectorAll(".tab-btn");

    // 3. 화면 전환 유틸리티
    let currentViewName = "setup";

    function syncExamPageTheme() {
        document.body.classList.remove("exam-eye-paper", "exam-eye-sepia", "exam-eye-dark");
        if (currentViewName === "exam" || currentViewName === "results") {
            const theme = localStorage.getItem("examMasterReaderTheme") || "paper";
            document.body.classList.add(`exam-eye-${theme}`);
            const fsize = parseInt(localStorage.getItem("examMasterReaderFontSize") || "18", 10) || 18;
            document.body.style.setProperty("--exam-font-size", `${fsize}px`);
        }
    }

    function showView(viewName) {
        currentViewName = viewName;
        setupView.classList.remove("active");
        examView.classList.remove("active");
        resultsView.classList.remove("active");

        setupView.classList.add("hidden");
        examView.classList.add("hidden");
        resultsView.classList.add("hidden");

        if (viewName === "setup") {
            setupView.classList.add("active");
            setupView.classList.remove("hidden");
            window.scrollTo({ top: 0, behavior: "smooth" });
        } else if (viewName === "exam") {
            examView.classList.add("active");
            examView.classList.remove("hidden");
            window.scrollTo({ top: 0, behavior: "smooth" });
        } else if (viewName === "results") {
            resultsView.classList.add("active");
            resultsView.classList.remove("hidden");
            window.scrollTo({ top: 0, behavior: "smooth" });
        }
        syncExamPageTheme();
    }

    function showLoading(title, desc) {
        loadingTitle.textContent = title || "처리 중입니다...";
        loadingDesc.textContent = desc || "잠시만 기다려 주세요.";
        loadingOverlay.classList.remove("hidden");
    }

    function hideLoading() {
        loadingOverlay.classList.add("hidden");
    }

    // 4. 라디오 버튼 UI 카드 토글
    function syncQuestionTypeForMode(modeVal) {
        if (!questionTypesSelect) return;
        if (modeVal === "theory_only") {
            questionTypesSelect.value = "multiple_choice";
            questionTypesSelect.disabled = true;
            if (questionTypeHint) {
                questionTypeHint.textContent = "🧠 계산 없는 객관식 이론 전용 모드: 4지선다 객관식으로 자동 고정됨";
            }
        } else {
            questionTypesSelect.disabled = false;
            if (questionTypeHint) {
                questionTypeHint.textContent = "계산 없는 객관식 이론 모드 선택 시 자동으로 4지선다 객관식으로 고정됩니다";
            }
        }
    }

    function selectAiModeRadio(targetMode) {
        modeRadios.forEach(radio => {
            const card = radio.closest(".radio-card");
            if (radio.value === targetMode) {
                radio.checked = true;
                if (card) card.classList.add("active");
            } else {
                if (card) card.classList.remove("active");
            }
        });
        syncQuestionTypeForMode(targetMode);
    }

    modeRadios.forEach(radio => {
        radio.addEventListener("change", () => {
            document.querySelectorAll(".radio-card").forEach(c => c.classList.remove("active"));
            radio.closest(".radio-card").classList.add("active");
            syncQuestionTypeForMode(radio.value);
        });
    });

    // 4-0. 문항 수 및 시험 시간 자유 맞춤 설정 핸들러
    if (countPresetChips.length > 0) {
        countPresetChips.forEach(chip => {
            chip.addEventListener("click", () => {
                const count = parseInt(chip.dataset.count, 10);
                if (customQuestionCountInput) {
                    customQuestionCountInput.value = count;
                }
                updateCountChipActive(count);
                syncAutoTimeLimit();
            });
        });
    }

    if (customQuestionCountInput) {
        customQuestionCountInput.addEventListener("input", () => {
            let count = parseInt(customQuestionCountInput.value, 10);
            if (!isNaN(count)) {
                updateCountChipActive(count);
                syncAutoTimeLimit();
            }
        });
    }

    function updateCountChipActive(count) {
        countPresetChips.forEach(c => {
            if (parseInt(c.dataset.count, 10) === count) {
                c.classList.add("active");
            } else {
                c.classList.remove("active");
            }
        });
    }

    function syncAutoTimeLimit() {
        const autoChip = document.querySelector('#timePresetRow .preset-chip[data-time="auto"]');
        if (autoChip && autoChip.classList.contains("active") && !unlimitedTimeToggle.checked) {
            const count = parseInt(customQuestionCountInput.value, 10) || 10;
            const autoMins = Math.max(10, count * 2);
            if (customTimeLimitInput) customTimeLimitInput.value = autoMins;
            if (timeHintText) timeHintText.textContent = `문항 수(${count}문제)에 맞춰 1문제당 2분(${autoMins}분)으로 자동 계산되었습니다.`;
        }
    }

    if (timePresetChips.length > 0) {
        timePresetChips.forEach(chip => {
            chip.addEventListener("click", () => {
                if (unlimitedTimeToggle && unlimitedTimeToggle.checked) {
                    unlimitedTimeToggle.checked = false;
                    syncUnlimitedState();
                }

                timePresetChips.forEach(c => c.classList.remove("active"));
                chip.classList.add("active");

                const timeMode = chip.dataset.time;
                if (timeMode === "auto") {
                    syncAutoTimeLimit();
                } else {
                    const mins = parseInt(timeMode, 10);
                    if (customTimeLimitInput) customTimeLimitInput.value = mins;
                    if (timeHintText) timeHintText.textContent = `시험 시간이 ${mins}분으로 설정되었습니다.`;
                }
            });
        });
    }

    if (customTimeLimitInput) {
        customTimeLimitInput.addEventListener("input", () => {
            timePresetChips.forEach(c => c.classList.remove("active"));
            const mins = parseInt(customTimeLimitInput.value, 10);
            if (!isNaN(mins)) {
                timePresetChips.forEach(c => {
                    if (c.dataset.time === String(mins)) {
                        c.classList.add("active");
                    }
                });
                if (timeHintText) timeHintText.textContent = `시험 시간 ${mins}분 직접 입력됨`;
            }
        });
    }

    if (unlimitedTimeToggle) {
        unlimitedTimeToggle.addEventListener("change", syncUnlimitedState);
    }

    function syncUnlimitedState() {
        if (!unlimitedTimeToggle) return;
        if (unlimitedTimeToggle.checked) {
            if (timeInputWrapper) timeInputWrapper.classList.add("disabled");
            if (timePresetRow) timePresetRow.classList.add("disabled");
            if (timeHintText) timeHintText.textContent = "⏱️ 시간 제한 없음: 제한 시간 없이 여유롭게 공부하며 풀 수 있습니다.";
            timePresetChips.forEach(c => c.classList.remove("active"));
        } else {
            if (timeInputWrapper) timeInputWrapper.classList.remove("disabled");
            if (timePresetRow) timePresetRow.classList.remove("disabled");
            if (timeHintText) timeHintText.textContent = "직접 분 단위로 입력하거나 프리셋을 선택할 수 있습니다.";
            const mins = parseInt(customTimeLimitInput.value, 10) || 20;
            timePresetChips.forEach(c => {
                if (c.dataset.time === String(mins)) c.classList.add("active");
            });
        }
    }

    // 4-1. PDF 파일 자동 추출 핸들러 (브라우저 PDF.js 직접 추출 + 서버 폴백 이중 엔진)
    if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }

    async function extractPdfInBrowser(file, onProgress) {
        if (!window.pdfjsLib) {
            throw new Error("PDF.js 라이브러리가 로드되지 않았습니다.");
        }
        const arrayBuffer = await file.arrayBuffer();
        const loadingTask = window.pdfjsLib.getDocument({
            data: arrayBuffer,
            cMapUrl: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/cmaps/",
            cMapPacked: true
        });
        const pdfDoc = await loadingTask.promise;
        const totalPages = pdfDoc.numPages;
        const extractedPages = [];

        for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
            if (onProgress && (pageNum === 1 || pageNum % 5 === 0 || pageNum === totalPages)) {
                onProgress(pageNum, totalPages);
            }
            const page = await pdfDoc.getPage(pageNum);
            const textContent = await page.getTextContent();
            let lastY = null;
            let pageLines = [];
            let currentLine = "";

            for (const item of textContent.items) {
                const str = item.str || "";
                const y = item.transform ? Math.round(item.transform[5]) : null;
                if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
                    if (currentLine.trim()) pageLines.push(currentLine.trim());
                    currentLine = str;
                } else {
                    currentLine += (currentLine && !currentLine.endsWith(" ") && !str.startsWith(" ") ? " " : "") + str;
                }
                if (y !== null) lastY = y;
            }
            if (currentLine.trim()) pageLines.push(currentLine.trim());

            const cleaned = pageLines.join("\n").trim();
            if (cleaned) {
                extractedPages.push(`--- [페이지 ${pageNum}] ---\n${cleaned}`);
            }
        }

        const fullText = extractedPages.join("\n\n");
        if (!fullText.trim()) {
            throw new Error("PDF에서 텍스트를 추출할 수 없습니다. (스캔된 이미지 전용 PDF일 수 있습니다)");
        }
        return {
            filename: file.name,
            total_pages: totalPages,
            extracted_length: fullText.length,
            text: fullText
        };
    }

    if (pdfFileInput) {
        pdfFileInput.addEventListener("change", async (e) => {
            const files = Array.from(e.target.files || []);
            if (!files.length) return;

            let totalExtractedFiles = 0;
            let totalPagesSum = 0;
            let totalCharsSum = 0;

            try {
                for (let i = 0; i < files.length; i++) {
                    const file = files[i];
                    const prefix = files.length > 1 ? `(${i + 1}/${files.length}) ` : "";
                    showImportStatus(`📄 ${prefix}[${file.name}] PDF 텍스트 고속 추출 중...`, "loading");

                    let data = null;

                    // 1차: 브라우저 내장 PDF.js로 즉시 추출 (용량 제한 없음, 네트워크 업로드 지연 없음)
                    try {
                        data = await extractPdfInBrowser(file, (curPage, maxPage) => {
                            showImportStatus(`📄 ${prefix}[${file.name}] 분석 중... (${curPage} / ${maxPage} 페이지)`, "loading");
                        });
                    } catch (clientErr) {
                        console.warn("브라우저 PDF 추출 폴백 -> 서버 API 시도:", clientErr);
                        // 스캔본 에러는 바로 표시
                        if (clientErr.message && clientErr.message.includes("스캔된 이미지")) {
                            throw clientErr;
                        }
                        // 2차 폴백: 서버 /api/extract-pdf 호출
                        const formData = new FormData();
                        formData.append("file", file);
                        const resp = await fetch("/api/extract-pdf", {
                            method: "POST",
                            body: formData
                        });
                        const serverData = await resp.json();
                        if (!resp.ok || !serverData.success) {
                            throw new Error(serverData.error || "PDF 추출 실패");
                        }
                        data = serverData;
                    }

                    if (lectureNotesInput.value.trim()) {
                        lectureNotesInput.value += `\n\n[추가 첨부: ${data.filename} (${data.total_pages}페이지)]\n` + data.text;
                    } else {
                        lectureNotesInput.value = `[첨부: ${data.filename} (${data.total_pages}페이지)]\n` + data.text;
                    }

                    totalExtractedFiles++;
                    totalPagesSum += data.total_pages;
                    totalCharsSum += data.extracted_length;
                }

                if (totalExtractedFiles === 1) {
                    showImportStatus(`✅ PDF 추출 성공! (${files[0].name}, 총 ${totalPagesSum}페이지, 약 ${totalCharsSum.toLocaleString()}자)`, "success");
                } else {
                    showImportStatus(`✅ PDF ${totalExtractedFiles}개 추출 성공! (총 ${totalPagesSum}페이지, 약 ${totalCharsSum.toLocaleString()}자)`, "success");
                }
            } catch (err) {
                const msg = (err.message === "Failed to fetch")
                    ? "네트워크 연결 또는 대용량 파일 처리 중 오류가 발생했습니다. 페이지를 새로고침(Ctrl+F5) 후 다시 첨부해 주세요."
                    : err.message;
                showImportStatus(`❌ PDF 오류: ${msg}`, "error");
            } finally {
                pdfFileInput.value = "";
            }
        });
    }

    // 4-2. URL 토글 및 웹 링크 텍스트 추출 핸들러
    if (toggleUrlBtn && urlInputRow) {
        toggleUrlBtn.addEventListener("click", () => {
            urlInputRow.classList.toggle("hidden");
            if (!urlInputRow.classList.contains("hidden")) {
                webUrlInput.focus();
            }
        });
    }

    if (fetchUrlBtn && webUrlInput) {
        fetchUrlBtn.addEventListener("click", async () => {
            const url = webUrlInput.value.trim();
            if (!url) {
                alert("웹페이지 URL 주소를 입력해 주세요.");
                return;
            }

            fetchUrlBtn.disabled = true;
            fetchUrlBtn.textContent = "추출 중...";
            showImportStatus("🔗 웹페이지 연결 및 본문 스크랩 중...", "loading");

            try {
                const resp = await fetch("/api/extract-url", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ url: url })
                });
                const data = await resp.json();

                if (!resp.ok || !data.success) {
                    throw new Error(data.error || "웹페이지 추출 실패");
                }

                if (lectureNotesInput.value.trim()) {
                    lectureNotesInput.value += `\n\n[웹 링크 추출: ${data.title}]\n` + data.text;
                } else {
                    lectureNotesInput.value = `[웹 링크 추출: ${data.title}]\n` + data.text;
                }
                showImportStatus(`✅ 웹 링크 추출 완료! (${data.title})`, "success");
                urlInputRow.classList.add("hidden");
                webUrlInput.value = "";
            } catch (err) {
                showImportStatus(`❌ 웹 링크 오류: ${err.message}`, "error");
            } finally {
                fetchUrlBtn.disabled = false;
                fetchUrlBtn.textContent = "본문 추출";
            }
        });
    }

    // 4-3. 중급회계 기말고사 (9~13주차 시험범위) 주차 및 풀이 모드 선택 핸들러
    const costChapterChips = document.querySelectorAll("#costChapterChips .week-chip");
    const readWeekNotesBtn = document.getElementById("readWeekNotesBtn");
    const instantPracticeExamBtn = document.getElementById("instantPracticeExamBtn");
    const selectedWeekNotesPanel = document.getElementById("selectedWeekNotesPanel");
    const selectedWeekNotesTitle = document.getElementById("selectedWeekNotesTitle");
    const selectedWeekNotesBody = document.getElementById("selectedWeekNotesBody");
    const closeWeekNotesBtn = document.getElementById("closeWeekNotesBtn");
    const startInstantFromNotesBtn = document.getElementById("startInstantFromNotesBtn");
    const blockPresetBtns = document.querySelectorAll(".block-preset-btn");

    function getCountAttrForFilter(filterMode) {
        if (filterMode === "lms_only") return "lms";
        if (filterMode === "calc_only") return "calc";
        if (filterMode === "theory_only") return "theory";
        return "all";
    }

    function getSelectedIaWeeks() {
        const allChip = Array.from(costChapterChips).find(c => c.dataset.week === "all");
        if (!costChapterChips.length || (allChip && allChip.classList.contains("active"))) {
            return ["all"];
        }
        const selected = [];
        costChapterChips.forEach(chip => {
            if (chip.dataset.week !== "all" && chip.classList.contains("active")) {
                selected.push(chip.dataset.week);
            }
        });
        return selected.length > 0 ? selected : ["all"];
    }

    function getSelectedQuizCount(filterOverride) {
        const filterMode = filterOverride || currentQuizFilter;
        const countKey = getCountAttrForFilter(filterMode);
        const allChip = Array.from(costChapterChips).find(c => c.dataset.week === "all");
        if (allChip && allChip.classList.contains("active")) {
            return parseInt(allChip.dataset[countKey] || "0", 10);
        }
        let sum = 0;
        costChapterChips.forEach(chip => {
            if (chip.dataset.week !== "all" && chip.classList.contains("active")) {
                sum += parseInt(chip.dataset[countKey] || "0", 10);
            }
        });
        return sum;
    }

    function updatePresetModeUI() {
        const countKey = getCountAttrForFilter(currentQuizFilter);

        costChapterChips.forEach(chip => {
            const base = chip.dataset.baseLabel;
            const cnt = chip.dataset[countKey];
            if (base && cnt !== undefined) {
                chip.textContent = `${base} · ${cnt}문항`;
            }
        });

        blockPresetBtns.forEach(btn => {
            const base = btn.dataset.baseLabel;
            const cnt = btn.dataset[countKey];
            if (base && cnt !== undefined) {
                btn.textContent = `${base} · ${cnt}문항`;
            }
        });

        const selectedCnt = getSelectedQuizCount(currentQuizFilter);
        if (instantPracticeExamBtn && !instantPracticeExamBtn.disabled) {
            if (currentQuizFilter === "lms_only") {
                instantPracticeExamBtn.textContent = `⭐ [Step 2] 선택한 범위 실제 LMS 퀴즈·과제만 0.1초 즉시 풀기 (${selectedCnt}문항)`;
            } else if (currentQuizFilter === "calc_only") {
                instantPracticeExamBtn.textContent = `🔢 [Step 2] 선택한 범위 교안 예제·계산만 0.1초 즉시 풀기 (${selectedCnt}문항)`;
            } else if (currentQuizFilter === "theory_only") {
                instantPracticeExamBtn.textContent = `🧠 [Step 2] 선택한 범위 계산 없는 이론 객관식 즉시 풀기 (${selectedCnt}문항)`;
            } else {
                instantPracticeExamBtn.textContent = `⚡ [Step 2] 선택한 범위 실전문제 0.1초 즉시 풀기 (${selectedCnt}문항)`;
            }
        }

        if (startInstantFromNotesBtn) {
            if (currentQuizFilter === "lms_only") {
                startInstantFromNotesBtn.textContent = `⭐ 이 범위 실제 LMS 퀴즈·과제만 바로 풀기 (${selectedCnt}문항)`;
            } else if (currentQuizFilter === "calc_only") {
                startInstantFromNotesBtn.textContent = `🔢 이 범위 교안 예제·계산만 바로 풀기 (${selectedCnt}문항)`;
            } else if (currentQuizFilter === "theory_only") {
                startInstantFromNotesBtn.textContent = `🧠 이 범위 이론 객관식만 바로 풀기 (${selectedCnt}문항)`;
            } else {
                startInstantFromNotesBtn.textContent = `⚡ 다 읽었어요! 이 범위 문제 바로 풀기 (${selectedCnt}문항)`;
            }
        }
    }

    function setQuizFilter(newFilter, syncAiMode = true) {
        currentQuizFilter = ["all", "lms_only", "calc_only", "theory_only"].includes(newFilter) ? newFilter : "all";
        quizFilterBtns.forEach(btn => {
            if (btn.dataset.filter === currentQuizFilter) {
                btn.classList.add("active");
            } else {
                btn.classList.remove("active");
            }
        });
        updatePresetModeUI();

        if (syncAiMode) {
            if (currentQuizFilter === "lms_only") {
                selectAiModeRadio("lms_only");
            } else if (currentQuizFilter === "calc_only") {
                selectAiModeRadio("calc_only");
            } else if (currentQuizFilter === "theory_only") {
                selectAiModeRadio("theory_only");
            } else {
                selectAiModeRadio("hit_focus");
            }
        }
    }

    if (quizFilterBtns.length > 0) {
        quizFilterBtns.forEach(btn => {
            btn.addEventListener("click", () => {
                setQuizFilter(btn.dataset.filter, true);
            });
        });
    }

    if (costChapterChips.length > 0) {
        const allChip = Array.from(costChapterChips).find(c => c.dataset.week === "all");
        const indivChips = Array.from(costChapterChips).filter(c => c.dataset.week !== "all");

        costChapterChips.forEach(chip => {
            chip.addEventListener("click", () => {
                if (chip.dataset.week === "all") {
                    indivChips.forEach(c => c.classList.remove("active"));
                    if (allChip) allChip.classList.add("active");
                } else {
                    if (allChip) allChip.classList.remove("active");
                    chip.classList.toggle("active");

                    const activeIndiv = indivChips.filter(c => c.classList.contains("active"));
                    if (activeIndiv.length === 0 || activeIndiv.length === indivChips.length) {
                        indivChips.forEach(c => c.classList.remove("active"));
                        if (allChip) allChip.classList.add("active");
                    }
                }
                updatePresetModeUI();
            });
        });
    }

    async function loadIntermediateAccountingPreset(weeksToLoad, filterOverride) {
        const quizFilter = filterOverride || currentQuizFilter;
        if (loadIaPresetBtn) {
            loadIaPresetBtn.disabled = true;
            loadIaPresetBtn.textContent = "⏳ 선택 범위 자료 불러오는 중...";
        }
        showPracticeImportStatus("📚 중급회계 기말고사 선택 범위 핵심 요약 & 실전문제 세팅 중...", "loading");

        try {
            const resp = await fetch("/api/load-preset", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    weeks: weeksToLoad || getSelectedIaWeeks(),
                    quiz_filter: quizFilter
                })
            });
            const data = await resp.json();

            if (!resp.ok || !data.success) {
                throw new Error(data.error || "프리셋 로드 실패");
            }

            lectureNotesInput.value = data.lecture_notes;
            practiceProblemsInput.value = data.practice_problems;

            if (data.subject && subjectNameInput) {
                subjectNameInput.value = data.subject;
            }

            if (questionTypesSelect) {
                questionTypesSelect.value = "multiple_choice";
            }

            if (quizFilter === "lms_only") {
                selectAiModeRadio("lms_only");
            } else if (quizFilter === "calc_only") {
                selectAiModeRadio("calc_only");
            } else if (quizFilter === "theory_only") {
                selectAiModeRadio("theory_only");
            }

            const modeBadge = data.filter_label ? ` [${data.filter_label}]` : "";
            showPracticeImportStatus(
                `🎉 [${data.week_label}]${modeBadge} 핵심요약 + 실전문제(${data.quiz_count}문항) 세팅 완료! [Step 2: 즉시 풀기] 또는 하단 'AI 실전 모의고사 생성'을 누르세요.`,
                "success"
            );
        } catch (err) {
            showPracticeImportStatus(`❌ 불러오기 오류: ${err.message}`, "error");
        } finally {
            if (loadIaPresetBtn) {
                loadIaPresetBtn.disabled = false;
                loadIaPresetBtn.textContent = "🤖 [Step 3] 하단 입력창에 세팅 (AI 변형 모의고사 출제용)";
            }
        }
    }

    // 추천 블록 버튼 클릭 시 해당 챕터 칩 자동 선택 + 요약노트 즉시 열기
    if (blockPresetBtns.length > 0) {
        blockPresetBtns.forEach(btn => {
            btn.addEventListener("click", async () => {
                blockPresetBtns.forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                const targetWeeks = (btn.dataset.weeks || "").split(",").map(s => s.trim()).filter(Boolean);
                costChapterChips.forEach(chip => {
                    if (targetWeeks.includes(chip.dataset.week)) {
                        chip.classList.add("active");
                    } else {
                        chip.classList.remove("active");
                    }
                });
                updatePresetModeUI();
                await openSelectedWeekNotes(targetWeeks);
            });
        });
    }

    updatePresetModeUI();

    // 4-3-1. 중급회계 핵심 용어 각주 사전 (긴 용어 우선 매칭)
    const ACCOUNTING_GLOSSARY = {
        "매각예정비유동자산": "쓰던 건물·기계를 '이제 안 쓰고 곧 팔겠다'고 따로 분류한 자산. Min(장부금액, 순공정가치)로 측정하고 감가상각을 즉시 중지합니다.",
        "기타포괄손익누계액": "당기순이익에 넣지 않고 자본 항목에 누적해 두는 미실현 손익 합계(재평가잉여금 등).",
        "재고자산평가충당금": "재고자산 시가(NRV)가 원가보다 떨어졌을 때 장부금액에서 깎아주는 차감 계정.",
        "손상차손누계액": "지금까지 인식한 자산 손상차손을 누적해 자산에서 차감 표시하는 계정.",
        "감가상각대상금액": "자산의 수명 동안 총 비용으로 나눠 털어낼 금액 (= 취득원가 − 잔존가치).",
        "감가상각누계액": "취득 이후 지금까지 매년 인식한 감가상각비를 모두 쌓아둔 자산 차감 계정.",
        "일반목적차입금": "특정 자산이 아니라 회사 운영 전반에 쓰려고 빌린 대출(그중 일부가 적격자산 건설에 투입).",
        "특정목적차입금": "특정 적격자산(예: 공장 신축)을 짓기 위해서만 딱 꼬집어 빌린 전용 대출.",
        "실지재고조사법": "평소엔 '매입'만 적다가 연말에 창고에서 직접 수량을 세어 매출원가를 역산하는 기장법(편의점·식료품 적합).",
        "순실현가능가치": "정상 영업에서 팔아 받을 예상 판매가격에서 완성·판매까지 추가 소요원가를 뺀 순매각금액(NRV, 기업특유가치).",
        "현금가격상당액": "장기할부로 살 때 외상 이자를 빼고 '오늘 즉시 현금으로 샀다면 낼 가격'(미래지급액의 현재가치).",
        "고정제조간접원가": "생산량과 무관하게 매달 일정하게 나가는 공장 건물·기계 감가상각비, 공장 관리비 등(정상조업도 기준 배부).",
        "변동제조간접원가": "생산량이 늘수록 비례해서 늘어나는 간접재료(윤활유), 간접노무(QC·연장수당), 동력비 등(실제사용 기준 배부).",
        "현금창출단위": "기계 1대 혼자 매출을 못 낼 때, 독립적으로 현금유입을 만드는 최소 자산 묶음(CGU, 예: 공장 생산라인·광산 전체).",
        "손상차손환입": "이전에 손상으로 깎았던 자산 가치가 다시 회복됐을 때 수익으로 되돌리는 것(한도 = 손상 미인식 시 장부금액, 영업권은 환입 금지!).",
        "재평가잉여금": "자산 시가가 올라서 생긴 미실현 이익을 모아두는 자본(OCI) 주머니. 처분 시 당기손익 재분류 금지, 이익잉여금 직접 대체만 허용.",
        "처분부대원가": "자산을 팔 때 직접 추가로 드는 법률비·인지세·거래세·자산 제거원가 등.",
        "복구충당부채": "매립지·폐기물처리장 사용이 끝난 뒤 원상복구할 의무 금액을 현재가치로 할인해 잡은 부채.",
        "자본화이자율": "여러 일반차입금의 이자율을 차입금액·기간으로 가중평균한 이자율 (= 총 일반이자비용 ÷ 총 일반차입금 평균액).",
        "이자보상배율": "영업이익 ÷ 이자비용. 회사가 번 영업이익으로 이자를 몇 배나 감당할 수 있는지 보는 지표.",
        "유효이자율법": "매년 '남아있는 빚(또는 채권) 장부금액 × 시장이자율'로 진짜 이자비용·이자수익을 계산하는 방법.",
        "비화폐성자산": "현금·채권처럼 받을 금액이 숫자로 고정되지 않은 자산(유형자산·무형자산·재고자산 등).",
        "식별가능성": "회사에서 떼어내 따로 팔 수 있거나(분리가능) 계약·법적 권리에서 발생하는 성질(영업권과 구별하는 기준).",
        "기업특유가치": "시장 평균가가 아니라 '특정 회사 자체의 사용 계획·상황'이 반영된 가치(사용가치·NRV 등).",
        "이익잉여금": "회사가 그동안 영업해서 벌어들여 사내에 쌓아둔 누적 순이익(자본 항목).",
        "기타포괄손익": "미실현 손익이라 올해 당기순이익에 넣지 않고 자본에 따로 모아두는 손익(OCI, 예: 재평가잉여금).",
        "손실부담계약": "계약을 이행하기 위해 드는 원가가 계약에서 얻을 효익(시가)보다 더 커서 손실이 확정된 계약(충당부채 인식).",
        "토지개량물": "주차장 포장·울타리처럼 토지 위에 설치했지만 수명이 유한하고 회사가 유지보수해 감가상각하는 자산.",
        "계속기록법": "재고가 입고·출고될 때마다 실시간으로 '재고자산'과 '매출원가'를 기록하는 기장법(자동차·고가 장비 적합).",
        "선입선출법": "먼저 들어온 재고가 먼저 팔려나간다고 가정하는 원가흐름(FIFO). 실지·계속기록법 결과가 항상 동일.",
        "후입선출법": "최근 들어온 재고가 먼저 팔려나간다고 가정하는 원가흐름(LIFO). K-IFRS에서는 적용 금지!",
        "가중평균법": "기초재고와 당기매입 원가를 평균 낸 단가로 매출원가·기말재고를 계산하는 방법(총평균법·이동평균법).",
        "이중체감법": "정액법 상각률의 2배(= 2 ÷ 내용연수)를 매년 기초 장부금액에 곱해 초기에 많이 상각하는 방법.",
        "연수합계법": "남은 내용연수 역순 비율을 상각대상금액(원가−잔존가치)에 곱해 매년 상각비가 줄어들게 하는 방법.",
        "생산량비례법": "시간 경과가 아니라 실제 생산량·채굴량 비율로 상각하는 방법(기중 취득 월할상각 안 함, 운휴 시 상각 중단).",
        "총장부금액": "감가상각누계액을 빼기 전 자산 계정의 원래 총액.",
        "순공정가치": "공정가치(시장가격)에서 처분부대원가(매각수수료 등)를 뺀 '지금 팔면 실제 손에 쥐는 금액'.",
        "회수가능액": "순공정가치(지금 팔 때)와 사용가치(계속 쓸 때) 중 '더 큰 금액(Max)'.",
        "이익유연화": "비용을 자산으로 돌리는 식으로 회사의 이익 변동을 인위적으로 매끄럽게 조절하는 행위.",
        "상업적 실질": "교환거래 결과 미래 현금흐름의 위험·시기·금액이나 기업특유가치가 공정가치 대비 유의적으로 바뀌는 성질.",
        "정상조업도": "정상적인 상황에서 수년간 평균적으로 달성할 것으로 예상되는 표준 생산량(계획된 점검 손실 고려).",
        "평균지출액": "공사에 지출한 돈을 당기 자본화기간 동안 묶여 있던 개월 수(월/12)로 가중평균한 금액.",
        "정부보조금": "정부가 자산 취득 등을 지원해 준 돈. 이연수익(총액법) 또는 자산차감(순액법) 선택 가능하며 순이익 효과는 동일.",
        "사업결합": "기업 합병·인수(M&A). 피취득자의 식별가능한 자산·부채를 공정가치로 인식하고 초과지급액은 영업권 처리.",
        "당기손익": "올해 포괄손익계산서에 바로 반영되어 당기순이익을 늘리거나 줄이는 수익·비용(PL).",
        "장부금액": "지금 회사 장부에 남아있는 순 자산가치(BV = 취득원가 − 감가상각누계액 − 손상차손누계액).",
        "공정가치": "지금 시장에서 합리적인 거래 당사자끼리 주고받을 수 있는 시가(FV).",
        "취득원가": "자산을 사거나 만들 때 의도한 상태로 준비하기까지 들어간 총 원가.",
        "잔존가치": "자산 수명(내용연수) 종료 시 처분해 건질 예상 순금액(RV = 예상처분가 − 처분비용).",
        "내용연수": "자산을 사용할 수 있을 것으로 예상되는 기간 또는 예상 총생산량.",
        "감가상각": "유형자산의 원가(−잔존가치)를 내용연수에 걸쳐 매년 체계적으로 비용(감가상각비)으로 배분하는 절차.",
        "현물출자": "현금 대신 회사의 주식을 발행·교부하고 토지·건물 등 자산을 넘겨받는 거래(취득자산 FV 우선).",
        "기부채납": "토지 용도변경(종상향) 등을 위해 부지 일부를 공원 등으로 조성해 지자체에 무상 이전하는 것.",
        "활성시장": "충분한 빈도와 규모로 동일 자산이 지속 거래되어 객관적 가격 정보를 제공하는 시장(무형자산 재평가 필수).",
        "적격자산": "의도된 용도로 사용·판매 가능 상태가 되는 데 상당한 기간이 걸리는 자산(차입원가 자본화 대상).",
        "손상차손": "자산의 장부금액이 회수가능액을 초과할 때 그 차액만큼 자산 가치를 깎고 인식하는 당기비용.",
        "사용가치": "자산을 계속 사용하면서 미래에 벌어들일 것으로 예상되는 현금흐름을 현재가치로 할인한 금액.",
        "공동자산": "본사 건물·전산설비·연구소처럼 회사 전체가 함께 쓰는 공용 자산(독립 현금유입 불가).",
        "전환원가": "제조업에서 원재료를 제품으로 전환하는 데 드는 원가 (= 직접노무원가 + 제조간접원가).",
        "투자부동산": "직접 영업에 쓰지 않고 임대수익이나 시세차익을 얻기 위해 보유하는 토지·건물.",
        "재평가모형": "최초 취득 후 매 보고기간(또는 3~5년)마다 자산을 공정가치(시가)로 재평가하는 회계정책.",
        "원가모형": "최초 취득원가에서 감가상각누계액·손상차손누계액만 차감해 유지하는 회계정책(시가 변동 미반영).",
        "자본화": "발생한 지출·이자를 당기 비용으로 떨지 않고 자산의 취득원가에 가산하는 회계처리.",
        "전진법": "회계추정 변경 시 과거 재무제표는 고치지 않고 올해와 미래 기간에만 변경 내용을 반영하는 방식.",
        "소급법": "회계정책 변경 시 처음부터 새 정책을 썼던 것처럼 비교표시 과거 재무제표까지 되돌아가 다시 작성하는 방식.",
        "영업권": "사업결합 시 피취득자 순자산 공정가치보다 더 지급한 웃돈(권리금). 분리가능하지 않고 손상 시 환입 금지!",
        "비한정": "무한대가 아니라 '순현금유입이 끝나는 시점을 예측할 수 없다'는 뜻(상각 안 하고 매년 의무 손상검사).",
        "미착품": "배·트럭 등으로 운송 중인 상품(FOB 선적지 = 매입자 재고 / FOB 도착지 = 판매자 재고).",
        "적송품": "수탁자(대리인)에게 대신 팔아달라고 보낸 위탁상품(제3자에게 팔리기 전까지 위탁자 재고).",
        "시송품": "고객에게 써보고 마음에 들면 사라고 먼저 보낸 상품(매입의사 통보 전까지 판매자 재고).",
        "연산품": "석유 정제처럼 하나의 공정에서 동시에 생산되는 복수의 주요 제품(상대적 판매가치로 원가 배분).",
        "부산물": "주산물을 만드는 과정에서 덤으로 나오는 가치가 작은 생산물(NRV로 측정해 주산물 원가에서 차감).",
        "저가법": "재고자산을 '취득원가'와 '순실현가능가치(NRV)' 중 낮은 금액으로 평가하는 원칙.",
        "운휴": "기계나 설비가 고장·수요부족 등으로 일시적으로 가동을 멈추고 쉬고 있는 상태(생산량비례법 외엔 계속 상각).",
        "상각": "무형자산의 원가를 유한한 내용연수에 걸쳐 체계적으로 비용 배분하는 절차.",
        "환입": "이전에 손실·감액 처리했던 금액을 가치 회복 시 다시 수익·자산으로 되돌리는 것.",
        "정률법": "매년 기초 장부금액에 일정 상각률을 곱해 초기엔 크게, 후기엔 작게 상각하는 체감잔액법.",
        "정액법": "상각대상금액을 내용연수로 똑같이 나눠 매년 동일한 감가상각비를 인식하는 방법.",
        "개별법": "재고 품목 하나하나의 실제 취득원가를 직접 추적해 매출원가·기말재고를 계산하는 방법.",
        "OCI": "기타포괄손익(Other Comprehensive Income). 미실현 손익이라 당기순이익에 넣지 않고 자본에 모아두는 항목.",
        "CGU": "현금창출단위(Cash Generating Unit). 독립적으로 현금유입을 창출하는 최소 자산 집단.",
        "NRV": "순실현가능가치(Net Realizable Value). 예상판매가격 − 추가완성원가 − 예상판매비용.",
        "FIFO": "선입선출법(First-In, First-Out). 먼저 입고된 재고가 먼저 판매된다고 가정하는 방법.",
        "LIFO": "후입선출법(Last-In, First-Out). 최근 입고된 재고가 먼저 판매된다고 가정(K-IFRS 금지!).",
        "FOB": "본선인도조건. FOB 선적지 = 선적 시 매입자 소유 / FOB 도착지 = 도착 시 매입자 소유.",
        "BV": "장부금액(Book Value). 취득원가 − 감가상각누계액 − 손상차손누계액.",
        "FV": "공정가치(Fair Value). 현재 시장에서 거래되는 시가.",
        "PL": "당기손익(Profit or Loss). 올해 손익계산서에 바로 반영되는 수익·비용.",
        "RV": "잔존가치(Residual Value). 내용연수 종료 시 예상 순처분가액.",
        "PV": "현재가치(Present Value). 미래 현금흐름을 할인율로 깎아 현재 시점으로 환산한 금액."
    };

    const GLOSSARY_TERMS_SORTED = Object.keys(ACCOUNTING_GLOSSARY).sort((a, b) => b.length - a.length);
    const GLOSSARY_REGEX = new RegExp(
        "(" + GLOSSARY_TERMS_SORTED.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")",
        "g"
    );

    function annotateHtmlWithFootnotes(htmlSegment, usedTermsMap, usedTermsOrder) {
        // HTML 태그와 일반 텍스트를 분리하여 텍스트 노드에만 안전하게 각주 마킹 적용
        const parts = htmlSegment.split(/(<[^>]+>)/g);
        return parts.map(part => {
            if (!part || part.startsWith("<")) return part;
            return part.replace(GLOSSARY_REGEX, (match, _p1, offset, fullStr) => {
                // 영문 약어는 앞뒤가 영문자일 때 오매칭 방지 (예: PRO 안에서 RO 등)
                if (/^[A-Za-z]+$/.test(match)) {
                    const prevCh = offset > 0 ? fullStr[offset - 1] : "";
                    const nextCh = offset + match.length < fullStr.length ? fullStr[offset + match.length] : "";
                    if (/[A-Za-z]/.test(prevCh) || /[A-Za-z]/.test(nextCh)) {
                        return match;
                    }
                }
                let isFirst = false;
                if (!usedTermsMap.has(match)) {
                    usedTermsOrder.push(match);
                    usedTermsMap.set(match, usedTermsOrder.length);
                    isFirst = true;
                }
                const fnNum = usedTermsMap.get(match);
                const supHtml = isFirst ? `<sup class="fn-sup">${fnNum}</sup>` : "";
                return `<span class="term-fn" tabindex="0" role="button" data-term="${escapeHtml(match)}" data-fn="${fnNum}">${match}${supHtml}</span>`;
            });
        }).join("");
    }

    function formatNotesToHtml(rawText) {
        const escaped = rawText
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
        const usedTermsMap = new Map();
        const usedTermsOrder = [];
        let inGlossaryBlock = false;

        const bodyHtml = escaped
            .split("\n")
            .map(line => {
                const t = line.trim();
                if (!t) {
                    if (inGlossaryBlock) inGlossaryBlock = false;
                    return '<div class="note-spacer"></div>';
                }
                if (t.startsWith("[") && t.endsWith("]")) {
                    inGlossaryBlock = false;
                    return `<div class="note-sec-banner">${t}</div>`;
                }
                if (t.startsWith("📘")) {
                    inGlossaryBlock = true;
                    return `<div class="note-callout note-glossary">${t}</div>`;
                }
                if (/^\d+\./.test(t)) {
                    inGlossaryBlock = false;
                    return `<div class="note-h4">${t}</div>`;
                }
                const highlighted = t
                    .replace(/(★[^:：\n]+[:：]?)/g, '<span class="note-star">$1</span>')
                    .replace(/('[^']+')/g, '<strong class="note-quote">$1</strong>');

                const annotated = inGlossaryBlock
                    ? highlighted
                    : annotateHtmlWithFootnotes(highlighted, usedTermsMap, usedTermsOrder);

                if (t.startsWith("💡")) {
                    return `<div class="note-callout note-why">${annotated}</div>`;
                }
                if (t.startsWith("🧭")) {
                    return `<div class="note-callout note-recipe">${annotated}</div>`;
                }
                if (t.startsWith("⚡")) {
                    return `<div class="note-callout note-compare">${annotated}</div>`;
                }
                if (t.startsWith("🚨")) {
                    return `<div class="note-callout note-trap">${annotated}</div>`;
                }
                if (t.startsWith("📌")) {
                    return `<div class="note-callout note-example">${annotated}</div>`;
                }
                return `<div class="note-bullet">${annotated}</div>`;
            })
            .join("");

        if (usedTermsOrder.length === 0) return bodyHtml;

        const footnotesItems = usedTermsOrder.map((term, idx) => `
            <div class="fn-list-item">
                <span class="fn-num-badge">${idx + 1}</span>
                <strong class="fn-term-name">${escapeHtml(term)}</strong>:
                <span class="fn-term-def">${escapeHtml(ACCOUNTING_GLOSSARY[term])}</span>
            </div>
        `).join("");

        return `${bodyHtml}
            <details class="note-footnotes-box">
                <summary class="note-footnotes-summary">📑 본문 용어 각주 모아보기 (${usedTermsOrder.length}개 · 본문의 점선 밑줄 용어를 눌러도 바로 뜻이 뜹니다)</summary>
                <div class="note-footnotes-list">${footnotesItems}</div>
            </details>`;
    }

    // 클릭/터치 시 즉시 뜨는 글로벌 각주 팝오버
    const fnPopoverEl = document.createElement("div");
    fnPopoverEl.id = "termFootnotePopover";
    fnPopoverEl.className = "term-fn-popover hidden";
    fnPopoverEl.innerHTML = `
        <div class="fn-pop-head">
            <span class="fn-pop-title" id="fnPopTitle"></span>
            <button type="button" class="fn-pop-close" id="fnPopClose" aria-label="각주 닫기">✕</button>
        </div>
        <div class="fn-pop-body" id="fnPopBody"></div>
    `;
    document.body.appendChild(fnPopoverEl);

    const fnPopTitle = document.getElementById("fnPopTitle");
    const fnPopBody = document.getElementById("fnPopBody");
    const fnPopClose = document.getElementById("fnPopClose");
    let activeFnAnchor = null;

    function hideFootnotePopover() {
        fnPopoverEl.classList.add("hidden");
        if (activeFnAnchor) {
            activeFnAnchor.classList.remove("fn-active");
            activeFnAnchor = null;
        }
    }

    function showFootnotePopover(anchorEl) {
        const term = anchorEl.dataset.term;
        const fnNum = anchorEl.dataset.fn;
        const def = ACCOUNTING_GLOSSARY[term];
        if (!def) return;

        if (activeFnAnchor === anchorEl && !fnPopoverEl.classList.contains("hidden")) {
            hideFootnotePopover();
            return;
        }
        if (activeFnAnchor) activeFnAnchor.classList.remove("fn-active");
        activeFnAnchor = anchorEl;
        activeFnAnchor.classList.add("fn-active");

        fnPopTitle.textContent = fnNum ? `📘 각주 ${fnNum} · ${term}` : `📘 용어 해설 · ${term}`;
        fnPopBody.textContent = def;

        // 현재 열려있는 리더기 테마에 맞춰 팝오버 테마 동기화
        fnPopoverEl.classList.remove("pop-paper", "pop-sepia", "pop-dark");
        fnPopoverEl.classList.add(`pop-${readerTheme || "paper"}`);
        fnPopoverEl.classList.remove("hidden");

        // 데스크톱 위치 계산 (모바일 640px 이하는 CSS 하단 고정 카드)
        if (window.innerWidth > 640) {
            const rect = anchorEl.getBoundingClientRect();
            const popW = Math.min(360, window.innerWidth - 24);
            fnPopoverEl.style.width = `${popW}px`;
            let left = rect.left + rect.width / 2 - popW / 2;
            left = Math.max(12, Math.min(left, window.innerWidth - popW - 12));
            const popH = fnPopoverEl.offsetHeight || 110;
            let top = rect.bottom + 8;
            if (top + popH > window.innerHeight - 12) {
                top = Math.max(12, rect.top - popH - 8);
            }
            fnPopoverEl.style.left = `${left}px`;
            fnPopoverEl.style.top = `${top}px`;
        } else {
            fnPopoverEl.style.left = "";
            fnPopoverEl.style.top = "";
            fnPopoverEl.style.width = "";
        }
    }

    if (fnPopClose) {
        fnPopClose.addEventListener("click", (e) => {
            e.stopPropagation();
            hideFootnotePopover();
        });
    }

    document.addEventListener("click", (e) => {
        const fnEl = e.target.closest(".term-fn");
        if (fnEl) {
            e.stopPropagation();
            showFootnotePopover(fnEl);
            return;
        }
        if (!e.target.closest("#termFootnotePopover")) {
            hideFootnotePopover();
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
            const fnEl = document.activeElement && document.activeElement.closest(".term-fn");
            if (fnEl) {
                e.preventDefault();
                showFootnotePopover(fnEl);
            }
        } else if (e.key === "Escape") {
            hideFootnotePopover();
        }
    });

    // 10분 컷 함정표 & 공식표(studyGuidePanel)에도 점선 밑줄 각주 자동 적용
    if (studyGuidePanel) {
        const sgMap = new Map();
        const sgOrder = [];
        studyGuidePanel.querySelectorAll(".trap-item, .formula-box li").forEach(el => {
            el.innerHTML = annotateHtmlWithFootnotes(el.innerHTML, sgMap, sgOrder);
        });
    }

    async function openSelectedWeekNotes(weeksOverride, filterOverride) {
        const weeks = weeksOverride || getSelectedIaWeeks();
        const quizFilter = filterOverride || currentQuizFilter;
        if (readWeekNotesBtn) {
            readWeekNotesBtn.disabled = true;
            readWeekNotesBtn.textContent = "⏳ 핵심요약 불러오는 중...";
        }
        try {
            const resp = await fetch("/api/load-preset", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ weeks, quiz_filter: quizFilter })
            });
            const data = await resp.json();
            if (!resp.ok || !data.success) throw new Error(data.error || "요약 로드 실패");

            lectureNotesInput.value = data.lecture_notes;
            practiceProblemsInput.value = data.practice_problems;
            if (data.subject && subjectNameInput) subjectNameInput.value = data.subject;

            if (selectedWeekNotesPanel && selectedWeekNotesBody) {
                const modeSuffix = data.filter_label ? ` · ${data.filter_label}` : "";
                selectedWeekNotesTitle.textContent = `📖 [${data.week_label}${modeSuffix}] 핵심 개념 & 말바꾸기 포인트 요약 (${data.quiz_count}문항 대기 중)`;
                const cardsHtml = (data.week_notes_list || []).map(item => `
                    <div class="week-note-card">
                        <div class="week-note-card-head">
                            <span class="week-note-badge">${item.week}</span>
                            <strong>${item.title}</strong>
                            <span class="week-note-qcount">${data.filter_label || "기출·예상"} ${item.quiz_count}문항</span>
                        </div>
                        <div class="week-note-card-content">
                            ${formatNotesToHtml(item.lecture_notes)}
                        </div>
                    </div>
                `).join("");
                selectedWeekNotesBody.innerHTML = cardsHtml;
                selectedWeekNotesPanel.classList.remove("hidden");
                selectedWeekNotesPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }
            updatePresetModeUI();
            showPracticeImportStatus(`📖 [${data.week_label}] 핵심요약 노트가 열렸습니다! 눈으로 스캔한 뒤 [Step 2: 즉시 풀기]를 눌러보세요.`, "success");
        } catch (err) {
            showPracticeImportStatus(`❌ 요약 불러오기 오류: ${err.message}`, "error");
        } finally {
            if (readWeekNotesBtn) {
                readWeekNotesBtn.disabled = false;
                readWeekNotesBtn.textContent = "📖 [Step 1] 선택한 범위 핵심요약 노트 먼저 읽기";
            }
        }
    }

    async function launchInstantPracticeExam(weeksOverride, filterOverride) {
        const weeks = weeksOverride || getSelectedIaWeeks();
        const quizFilter = filterOverride || currentQuizFilter;
        if (instantPracticeExamBtn) {
            instantPracticeExamBtn.disabled = true;
            instantPracticeExamBtn.textContent = "⚡ 실전 문제 세팅 중...";
        }
        try {
            const resp = await fetch("/api/load-preset", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ weeks, quiz_filter: quizFilter })
            });
            const data = await resp.json();
            if (!resp.ok || !data.success || !data.instant_exam) {
                throw new Error(data.error || "기출문제 로드 실패");
            }
            if (!data.instant_exam.questions || data.instant_exam.questions.length === 0) {
                throw new Error("선택한 조건에 해당하는 문항이 없습니다.");
            }
            lectureNotesInput.value = data.lecture_notes;
            practiceProblemsInput.value = data.practice_problems;
            if (data.subject && subjectNameInput) subjectNameInput.value = data.subject;

            currentExam = data.instant_exam;
            userAnswers = {};
            startExamSession(currentExam);
        } catch (err) {
            alert(`오류 발생: ${err.message}`);
        } finally {
            if (instantPracticeExamBtn) {
                instantPracticeExamBtn.disabled = false;
            }
            updatePresetModeUI();
        }
    }

    if (readWeekNotesBtn) {
        readWeekNotesBtn.addEventListener("click", () => openSelectedWeekNotes());
    }
    if (instantPracticeExamBtn) {
        instantPracticeExamBtn.addEventListener("click", () => launchInstantPracticeExam());
    }
    if (startInstantFromNotesBtn) {
        startInstantFromNotesBtn.addEventListener("click", () => {
            if (selectedWeekNotesPanel) {
                selectedWeekNotesPanel.classList.remove("reader-fullscreen");
            }
            document.body.classList.remove("reader-fs-lock");
            syncFullscreenButtons();
            launchInstantPracticeExam();
        });
    }
    if (closeWeekNotesBtn && selectedWeekNotesPanel) {
        closeWeekNotesBtn.addEventListener("click", () => {
            selectedWeekNotesPanel.classList.remove("reader-fullscreen");
            document.body.classList.remove("reader-fs-lock");
            selectedWeekNotesPanel.classList.add("hidden");
            syncFullscreenButtons();
        });
    }

    if (loadIaPresetBtn) {
        loadIaPresetBtn.addEventListener("click", () => {
            loadIntermediateAccountingPreset(getSelectedIaWeeks());
        });
    }

    // 내장 초압축 요약노트 & 말바꾸기 함정표 토글
    if (toggleStudyGuideBtn && studyGuidePanel) {
        toggleStudyGuideBtn.addEventListener("click", () => {
            studyGuidePanel.classList.toggle("hidden");
            if (!studyGuidePanel.classList.contains("hidden")) {
                studyGuidePanel.scrollIntoView({ behavior: "smooth", block: "start" });
            } else {
                studyGuidePanel.classList.remove("reader-fullscreen");
                document.body.classList.remove("reader-fs-lock");
                syncFullscreenButtons();
            }
        });
    }

    if (closeStudyGuideBtn && studyGuidePanel) {
        closeStudyGuideBtn.addEventListener("click", () => {
            studyGuidePanel.classList.remove("reader-fullscreen");
            document.body.classList.remove("reader-fs-lock");
            studyGuidePanel.classList.add("hidden");
            syncFullscreenButtons();
        });
    }

    // 4-4. 눈 편한 e-book 노트 리더기 컨트롤 (배경 테마 · 글자 크기 · 전체화면)
    const eyeReaders = document.querySelectorAll(".eye-reader");
    const readerThemeBtns = document.querySelectorAll(".reader-theme-btn");
    const readerFontDecBtns = document.querySelectorAll(".reader-font-dec");
    const readerFontIncBtns = document.querySelectorAll(".reader-font-inc");
    const readerFontLabels = document.querySelectorAll(".reader-font-label");
    const readerFsBtns = document.querySelectorAll(".reader-fs-btn");

    const FONT_SIZES = [15, 17, 18, 20, 22, 24];
    let readerTheme = localStorage.getItem("examMasterReaderTheme") || "paper";
    let readerFontSize = parseInt(localStorage.getItem("examMasterReaderFontSize") || "18", 10);
    if (!FONT_SIZES.includes(readerFontSize)) readerFontSize = 18;

    function applyReaderPreferences() {
        eyeReaders.forEach(panel => {
            panel.classList.remove("reader-theme-paper", "reader-theme-sepia", "reader-theme-dark");
            panel.classList.add(`reader-theme-${readerTheme}`);
            panel.style.setProperty("--reader-font-size", `${readerFontSize}px`);
        });
        readerThemeBtns.forEach(btn => {
            btn.classList.toggle("active", btn.dataset.readerTheme === readerTheme);
        });
        readerFontLabels.forEach(lbl => {
            lbl.textContent = `${readerFontSize}px`;
        });
        syncExamPageTheme();
    }

    function syncFullscreenButtons() {
        readerFsBtns.forEach(btn => {
            const target = document.getElementById(btn.dataset.fsTarget);
            const isFs = target && target.classList.contains("reader-fullscreen");
            btn.textContent = isFs ? "⤡ 원래 크기" : "⛶ 큰 화면";
            btn.classList.toggle("active", Boolean(isFs));
        });
    }

    readerThemeBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            readerTheme = btn.dataset.readerTheme || "paper";
            localStorage.setItem("examMasterReaderTheme", readerTheme);
            applyReaderPreferences();
        });
    });

    readerFontDecBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            const idx = FONT_SIZES.indexOf(readerFontSize);
            if (idx > 0) {
                readerFontSize = FONT_SIZES[idx - 1];
                localStorage.setItem("examMasterReaderFontSize", String(readerFontSize));
                applyReaderPreferences();
            }
        });
    });

    readerFontIncBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            const idx = FONT_SIZES.indexOf(readerFontSize);
            if (idx >= 0 && idx < FONT_SIZES.length - 1) {
                readerFontSize = FONT_SIZES[idx + 1];
                localStorage.setItem("examMasterReaderFontSize", String(readerFontSize));
                applyReaderPreferences();
            }
        });
    });

    readerFsBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            const target = document.getElementById(btn.dataset.fsTarget);
            if (!target) return;
            const willExpand = !target.classList.contains("reader-fullscreen");
            eyeReaders.forEach(p => p.classList.remove("reader-fullscreen"));
            if (willExpand) {
                target.classList.add("reader-fullscreen");
                document.body.classList.add("reader-fs-lock");
                target.scrollTop = 0;
            } else {
                document.body.classList.remove("reader-fs-lock");
            }
            syncFullscreenButtons();
        });
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            let hadFs = false;
            eyeReaders.forEach(p => {
                if (p.classList.contains("reader-fullscreen")) {
                    p.classList.remove("reader-fullscreen");
                    hadFs = true;
                }
            });
            if (hadFs) {
                document.body.classList.remove("reader-fs-lock");
                syncFullscreenButtons();
            }
        }
    });

    applyReaderPreferences();
    syncFullscreenButtons();

    function showPracticeImportStatus(msg, type) {
        if (!practiceImportStatusPill) return;
        practiceImportStatusPill.textContent = msg;
        practiceImportStatusPill.className = `import-status-pill ${type}`;
        practiceImportStatusPill.classList.remove("hidden");
        if (type === "success") {
            setTimeout(() => {
                practiceImportStatusPill.classList.add("hidden");
            }, 8000);
        }
    }

    function showImportStatus(msg, type) {
        if (!importStatusPill) return;
        importStatusPill.textContent = msg;
        importStatusPill.className = `import-status-pill ${type}`;
        importStatusPill.classList.remove("hidden");
        if (type === "success") {
            setTimeout(() => {
                importStatusPill.classList.add("hidden");
            }, 6000);
        }
    }

    // 5. 상단 히어로 원클릭 바로 풀기 버튼들
    if (loadSampleBtn) {
        loadSampleBtn.addEventListener("click", async () => {
            costChapterChips.forEach(c => {
                if (c.dataset.week === "all") c.classList.add("active");
                else c.classList.remove("active");
            });
            updatePresetModeUI();
            await openSelectedWeekNotes(["all"]);

            loadSampleBtn.style.background = "rgba(16, 185, 129, 0.25)";
            loadSampleBtn.style.color = "#34d399";
            loadSampleBtn.innerHTML = "<span>✅ 중급회계 기말고사 (9~13주차) 노트 &amp; 족보 오픈 완료!</span>";
            setTimeout(() => {
                loadSampleBtn.style.background = "";
                loadSampleBtn.style.color = "";
                loadSampleBtn.innerHTML = "<span>⚡ 중급회계 기말고사 (9~13주차 전범위) 1초 만에 불러오기</span>";
            }, 2500);
        });
    }

    if (quickLmsOnlyBtn) {
        quickLmsOnlyBtn.addEventListener("click", async () => {
            costChapterChips.forEach(c => {
                if (c.dataset.week === "all") c.classList.add("active");
                else c.classList.remove("active");
            });
            setQuizFilter("lms_only", true);
            await launchInstantPracticeExam(["all"], "lms_only");
        });
    }

    if (quickCalcOnlyBtn) {
        quickCalcOnlyBtn.addEventListener("click", async () => {
            costChapterChips.forEach(c => {
                if (c.dataset.week === "all") c.classList.add("active");
                else c.classList.remove("active");
            });
            setQuizFilter("calc_only", true);
            await launchInstantPracticeExam(["all"], "calc_only");
        });
    }

    if (quickTheoryOnlyBtn) {
        quickTheoryOnlyBtn.addEventListener("click", async () => {
            costChapterChips.forEach(c => {
                if (c.dataset.week === "all") c.classList.add("active");
                else c.classList.remove("active");
            });
            setQuizFilter("theory_only", true);
            await launchInstantPracticeExam(["all"], "theory_only");
        });
    }

    // 6. 시험 생성 폼 제출 핸들러
    setupForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const lectureNotes = lectureNotesInput.value.trim();
        const practiceProblems = practiceProblemsInput.value.trim();
        const subjectName = subjectNameInput.value.trim() || "중급회계 기말고사 (9~13주차) 모의평가";
        const selectedMode = document.querySelector('input[name="mode"]:checked').value;
        const questionTypes = (selectedMode === "theory_only") ? "multiple_choice" : questionTypesSelect.value;
        const difficulty = examDifficultySelect ? examDifficultySelect.value : "hard";

        // 사용자가 자유롭게 입력한 문항 수 (기본 10, 범위 1~50)
        let questionCount = parseInt(customQuestionCountInput ? customQuestionCountInput.value : 10, 10);
        if (isNaN(questionCount) || questionCount < 1) questionCount = 10;
        if (questionCount > 50) questionCount = 50;
        if (customQuestionCountInput) customQuestionCountInput.value = questionCount;

        // 사용자가 자유롭게 입력한 시험 시간 (0이면 무제한 모드)
        let timeLimitMinutes = 0;
        if (!unlimitedTimeToggle || !unlimitedTimeToggle.checked) {
            timeLimitMinutes = parseInt(customTimeLimitInput ? customTimeLimitInput.value : 20, 10);
            if (isNaN(timeLimitMinutes) || timeLimitMinutes < 1) {
                timeLimitMinutes = Math.max(10, questionCount * 2);
            }
        }

        if (!lectureNotes && !practiceProblems) {
            alert("상단 [Step 3: 하단 입력창에 세팅] 버튼을 누르거나 강의 자료를 입력해 주세요!");
            return;
        }

        const modeLabelMap = {
            hit_focus: "🎯 족보·교안 적중 모드",
            comprehensive: "📚 전범위 심화 모드",
            lms_only: "⭐ 실제 LMS 퀴즈·연습문제 집중 모드",
            calc_only: "🔢 교안 예제·계산/분개 집중 모드",
            theory_only: "🧠 계산 없는 객관식 이론 전용 모드"
        };
        const modeLabel = modeLabelMap[selectedMode] || "실전 모드";
        const timeMsg = (timeLimitMinutes === 0) ? "무제한 연습 모드" : `${timeLimitMinutes}분 제한`;
        showLoading(
            "AI 수석 출제위원이 중급회계 실전 시험 문제를 출제하고 있습니다...",
            `[${subjectName}] ${modeLabel} | ${questionCount}문항 (${timeMsg}) 맞춤형 모의고사를 구성 중입니다.`
        );

        // 대용량 PDF 텍스트(5만 자 초과)의 경우 전 범위를 균등 샘플링하여 전송 용량 및 AI 응답 속도 최적화
        let optimizedLectureNotes = lectureNotes;
        const MAX_NOTES_CHARS = 50000;
        if (optimizedLectureNotes.length > MAX_NOTES_CHARS) {
            const chunks = optimizedLectureNotes.split(/(?=--- \[페이지 \d+\] ---)/);
            if (chunks.length > 10) {
                const step = Math.max(1, Math.ceil(chunks.length / 80));
                const sampled = chunks.filter((_, idx) => idx % step === 0);
                optimizedLectureNotes = sampled.join("\n").slice(0, MAX_NOTES_CHARS);
            } else {
                optimizedLectureNotes = optimizedLectureNotes.slice(0, MAX_NOTES_CHARS);
            }
        }

        try {
            const response = await fetch("/api/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    lecture_notes: optimizedLectureNotes,
                    practice_problems: practiceProblems,
                    subject_name: subjectName,
                    mode: selectedMode,
                    difficulty: difficulty,
                    question_count: questionCount,
                    time_limit_minutes: timeLimitMinutes,
                    question_types: questionTypes
                })
            });

            const data = await response.json();
            if (!response.ok || !data.success) {
                throw new Error(data.error || "시험 생성에 실패했습니다.");
            }

            currentExam = data.exam;
            userAnswers = {};
            startExamSession(currentExam);

        } catch (err) {
            alert(`오류 발생: ${err.message}`);
        } finally {
            hideLoading();
        }
    });

    // 7. 실전 시험 세션 시작
    function startExamSession(exam) {
        examSubjectPill.textContent = exam.subject || "중급회계 기말고사";
        examTitleText.textContent = exam.exam_title || "실전 모의고사";
        
        // 시간 설정 (0: 무제한 모드)
        const limitMinutes = (typeof exam.time_limit_minutes === "number") ? exam.time_limit_minutes : 20;
        isUnlimitedTime = (limitMinutes <= 0);

        if (isUnlimitedTime) {
            totalExamSeconds = 0;
            remainingSeconds = 0;
            timeSpentSeconds = 0;
            if (timerLabel) timerLabel.textContent = "⏱️ 경과 시간 (무제한)";
        } else {
            totalExamSeconds = limitMinutes * 60;
            remainingSeconds = totalExamSeconds;
            timeSpentSeconds = 0;
            if (timerLabel) timerLabel.textContent = "⏱️ 남은 시간";
        }

        renderQuestions(exam.questions);
        startTimer();
        updateExamProgress();
        showView("exam");
    }

    // 8. 문제 렌더링
    function renderQuestions(questions) {
        questionsContainer.innerHTML = "";

        questions.forEach((q, idx) => {
            const card = document.createElement("div");
            card.className = "q-card";
            card.id = `qCard_${q.id}`;

            const isMultiple = (q.type === "multiple_choice");
            const typeLabel = isMultiple ? "객관식" : "주관식 단답형";
            const sourceBadge = q.source_tag ? `<span class="q-source-tag">🎯 ${q.source_tag}</span>` : "";

            let questionBodyHtml = "";

            if (q.code_snippet) {
                questionBodyHtml += `<pre class="q-code-snippet"><code>${escapeHtml(q.code_snippet)}</code></pre>`;
            }

            if (isMultiple && q.options && q.options.length > 0) {
                // 객관식 4~5지선다
                const optionsHtml = q.options.map((opt, optIdx) => {
                    const isSelected = (userAnswers[q.id] === opt);
                    return `
                        <button type="button" class="option-choice-btn ${isSelected ? 'selected' : ''}" data-qid="${q.id}" data-val="${escapeHtml(opt)}">
                            <span class="choice-marker">${optIdx + 1}</span>
                            <span class="choice-text">${escapeHtml(opt)}</span>
                        </button>
                    `;
                }).join("");

                questionBodyHtml += `<div class="options-list">${optionsHtml}</div>`;
            } else {
                // 주관식 단답형
                const currentVal = userAnswers[q.id] || "";
                questionBodyHtml += `
                    <div class="subjective-input-box">
                        <input type="text" class="subjective-input" data-qid="${q.id}" placeholder="정답 키워드 또는 용어를 입력하세요..." value="${escapeHtml(currentVal)}">
                    </div>
                `;
            }

            card.innerHTML = `
                <div class="q-card-header">
                    <div class="q-num-wrap">
                        <span class="q-badge">Q${idx + 1}</span>
                        <span class="q-type-pill">${typeLabel}</span>
                    </div>
                    ${sourceBadge}
                </div>
                <h3 class="q-title">${escapeHtml(q.question)}</h3>
                ${questionBodyHtml}
            `;

            questionsContainer.appendChild(card);
        });

        // 객관식 선택 이벤트 리스너 등록 (풀 때는 선택만 하고, 다 푼 뒤 '답안 제출 및 채점' 클릭 시 결과 표시)
        document.querySelectorAll(".option-choice-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                const qid = btn.getAttribute("data-qid");
                const val = btn.getAttribute("data-val");

                // 같은 카드의 다른 버튼 선택 해제
                const parent = btn.closest(".options-list");
                parent.querySelectorAll(".option-choice-btn").forEach(b => b.classList.remove("selected"));

                btn.classList.add("selected");
                userAnswers[qid] = val;

                // 카드 상태 업데이트
                document.getElementById(`qCard_${qid}`).classList.add("answered");
                updateExamProgress();
            });
        });

        // 주관식 입력 이벤트 리스너 등록
        document.querySelectorAll(".subjective-input").forEach(input => {
            input.addEventListener("input", () => {
                const qid = input.getAttribute("data-qid");
                const val = input.value.trim();

                if (val) {
                    userAnswers[qid] = val;
                    document.getElementById(`qCard_${qid}`).classList.add("answered");
                } else {
                    delete userAnswers[qid];
                    document.getElementById(`qCard_${qid}`).classList.remove("answered");
                }
                updateExamProgress();
            });
        });
    }

    // 9. 프로그레스 바 및 응답 개수 갱신
    function updateExamProgress() {
        if (!currentExam) return;
        const total = currentExam.questions.length;
        const answeredCount = Object.keys(userAnswers).length;
        const percentage = Math.round((answeredCount / total) * 100);

        answeredProgressText.textContent = `${answeredCount} / ${total} 완료 (${percentage}%)`;
        examProgressBar.style.width = `${percentage}%`;
    }

    // 10. 타이머 관리
    function startTimer() {
        clearInterval(timerInterval);
        timerBox.classList.remove("warning");

        function updateDisplay() {
            if (isUnlimitedTime) {
                const mins = Math.floor(timeSpentSeconds / 60);
                const secs = timeSpentSeconds % 60;
                timerDisplay.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
            } else {
                const mins = Math.floor(remainingSeconds / 60);
                const secs = remainingSeconds % 60;
                timerDisplay.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

                if (remainingSeconds <= 180) { // 3분 미만
                    timerBox.classList.add("warning");
                }
            }
        }

        updateDisplay();

        timerInterval = setInterval(() => {
            timeSpentSeconds++;

            if (!isUnlimitedTime) {
                remainingSeconds--;
                updateDisplay();

                if (remainingSeconds <= 0) {
                    clearInterval(timerInterval);
                    alert("⏱️ 시험 시간이 종료되었습니다! 작성하신 답안을 자동으로 제출합니다.");
                    submitExamAnswers();
                }
            } else {
                updateDisplay();
            }
        }, 1000);
    }

    function stopTimer() {
        clearInterval(timerInterval);
    }

    // 11. 시험 중단 / 제출 핸들러
    quitExamBtn.addEventListener("click", () => {
        if (confirm("시험을 중단하고 처음 화면으로 돌아가시겠습니까? 작성 중인 답안은 저장되지 않습니다.")) {
            stopTimer();
            showView("setup");
        }
    });

    submitExamBtn.addEventListener("click", () => {
        if (!currentExam) return;
        const total = currentExam.questions.length;
        const answeredCount = Object.keys(userAnswers).length;

        if (answeredCount < total) {
            const unanswered = total - answeredCount;
            if (!confirm(`아직 풀지 않은 문제가 ${unanswered}개 있습니다.\n그래도 답안을 최종 제출하고 채점하시겠습니까?`)) {
                return;
            }
        } else {
            if (!confirm("모든 문제에 답안을 작성하셨습니다.\n최종 제출하고 채점하시겠습니까?")) {
                return;
            }
        }

        submitExamAnswers();
    });

    // 12. 답안 즉시 채점 (0.05초 초고속 로컬 채점 엔진 - 네트워크 지연 및 3분 대기 원천 제거)
    async function submitExamAnswers() {
        stopTimer();
        if (!currentExam || !currentExam.questions) return;

        const questions = currentExam.questions;
        const totalQuestions = questions.length;
        const pointPerQ = Math.round((100.0 / totalQuestions) * 10) / 10;
        let correctCount = 0;
        const gradedQuestions = [];

        questions.forEach(q => {
            const qid = String(q.id);
            const qType = q.type || "multiple_choice";
            const correctAns = String(q.correct_answer || "").trim();
            const userAns = String(userAnswers[qid] || "").trim();
            const keywords = Array.isArray(q.keywords) ? q.keywords : [];

            let isCorrect = false;
            let earnedPoints = 0;

            if (qType === "multiple_choice") {
                if (userAns && (userAns === correctAns || (correctAns.length >= 2 && userAns.slice(0, 2) === correctAns.slice(0, 2)))) {
                    isCorrect = true;
                    earnedPoints = pointPerQ;
                    correctCount++;
                }
            } else {
                const normUser = userAns.toLowerCase().replace(/\s+/g, "");
                const normCorrect = correctAns.toLowerCase().replace(/\s+/g, "");
                if (normUser && (normUser === normCorrect || keywords.some(kw => kw && normUser.includes(String(kw).toLowerCase().replace(/\s+/g, ""))))) {
                    isCorrect = true;
                    earnedPoints = pointPerQ;
                    correctCount++;
                }
            }

            gradedQuestions.push({
                id: q.id,
                type: qType,
                question: q.question,
                code_snippet: q.code_snippet || "",
                options: q.options || [],
                user_answer: userAns ? userAns : "(미응답)",
                correct_answer: correctAns,
                is_correct: isCorrect,
                explanation: q.explanation || "",
                source_tag: q.source_tag || "",
                difficulty: q.difficulty || "보통",
                earned_points: earnedPoints
            });
        });

        const score = Math.round((correctCount / totalQuestions) * 100);
        let grade = "F";
        if (score >= 95) grade = "A+";
        else if (score >= 90) grade = "A0";
        else if (score >= 85) grade = "B+";
        else if (score >= 80) grade = "B0";
        else if (score >= 75) grade = "C+";
        else if (score >= 70) grade = "C0";
        else if (score >= 60) grade = "D";

        const wrongItems = gradedQuestions.filter(g => !g.is_correct);
        let aiPrescription = "";
        if (wrongItems.length === 0) {
            aiPrescription = `🎉 완벽합니다! 총 ${totalQuestions}문항을 모두 맞혀 100점(${grade})을 달성하셨습니다. 중급회계 기말고사 9~13주차(유형·무형·차입원가·손상·재고자산) K-IFRS 핵심 개념과 계산·분개 응용력이 모두 만점 수준입니다!`;
        } else {
            const weakTags = [];
            wrongItems.forEach(w => {
                const tag = (w.source_tag || "").trim();
                if (tag && !weakTags.includes(tag)) weakTags.push(tag);
            });
            const tagSummary = weakTags.length > 0 ? weakTags.slice(0, 4).join(", ") : "핵심 개념 및 계산 응용";
            aiPrescription = `총 ${totalQuestions}문항 중 ${correctCount}문항 정답(${score}점, ${grade} 등급)을 기록하셨습니다! 집중 보완이 필요한 취약 영역은 [${tagSummary}] 파트(오답 ${wrongItems.length}문항)입니다. 하단 '오답 노트' 탭을 눌러 틀린 문제의 [선지별 정·오답 분석]과 [단계별 계산 풀이]를 다시 풀어보시면 실제 시험에서 최소 15~20점 이상 즉시 상승할 수 있습니다!`;
        }

        gradedResults = {
            success: true,
            score: score,
            grade: grade,
            correct_count: correctCount,
            wrong_count: totalQuestions - correctCount,
            total_questions: totalQuestions,
            time_spent_seconds: timeSpentSeconds,
            graded_questions: gradedQuestions,
            ai_prescription: aiPrescription
        };

        hideLoading();
        displayResults(gradedResults);
    }

    // 13. 성적표 및 오답노트 결과 화면 렌더링
    function displayResults(results) {
        finalScore.textContent = results.score;
        gradeBadge.textContent = results.grade;

        // 등급별 뱃지 컬러 스타일링
        if (results.score >= 90) {
            gradeBadge.style.background = "linear-gradient(135deg, #10b981, #059669)";
        } else if (results.score >= 80) {
            gradeBadge.style.background = "linear-gradient(135deg, #6366f1, #38bdf8)";
        } else if (results.score >= 70) {
            gradeBadge.style.background = "linear-gradient(135deg, #f59e0b, #d97706)";
        } else {
            gradeBadge.style.background = "linear-gradient(135deg, #f43f5e, #e11d48)";
        }

        const mins = Math.floor(results.time_spent_seconds / 60);
        const secs = results.time_spent_seconds % 60;
        scoreStatsText.textContent = `총 ${results.total_questions}문제 중 ${results.correct_count}문제 정답 (${results.score}점) | 소요 시간: ${mins}분 ${secs}초`;

        // AI 종합 진단
        aiPrescriptionContent.textContent = results.ai_prescription || "수고하셨습니다! 틀린 문제의 핵심 개념을 복습해 보세요.";

        // 카운트 숫자 갱신
        countAll.textContent = results.total_questions;
        countWrong.textContent = results.wrong_count;
        countCorrect.textContent = results.correct_count;

        // 틀린 문제 재응시 버튼 토글
        if (results.wrong_count > 0) {
            retryWrongOnlyBtn.style.display = "inline-flex";
            retryWrongOnlyBtn.innerHTML = `<span>🔴 틀린 문제 ${results.wrong_count}개만 다시 풀기</span>`;
        } else {
            retryWrongOnlyBtn.style.display = "none";
        }

        renderGradedCards(results.graded_questions, "all");
        showView("results");
    }

    // 14. 채점된 문제 상세 리뷰 카드 렌더링
    function renderGradedCards(gradedList, filter = "all") {
        gradedReviewList.innerHTML = "";

        const filtered = gradedList.filter(g => {
            if (filter === "wrong") return !g.is_correct;
            if (filter === "correct") return g.is_correct;
            return true;
        });

        if (filtered.length === 0) {
            gradedReviewList.innerHTML = `
                <div style="text-align: center; padding: 40px; color: var(--text-muted);">
                    해당하는 문제가 없습니다.
                </div>
            `;
            return;
        }

        filtered.forEach((g, idx) => {
            const card = document.createElement("div");
            card.className = `review-card ${g.is_correct ? 'correct' : 'wrong'}`;

            const resultTag = g.is_correct
                ? `<span class="result-tag-correct">🟢 정답 (+${g.earned_points}점)</span>`
                : `<span class="result-tag-wrong">🔴 오답 (0점)</span>`;

            const sourceBadge = g.source_tag ? `<span class="q-source-tag">🎯 ${g.source_tag}</span>` : "";

            let codeSnippetHtml = "";
            if (g.code_snippet) {
                codeSnippetHtml = `<pre class="q-code-snippet"><code>${escapeHtml(g.code_snippet)}</code></pre>`;
            }

            // 4~5지선다 전체 보기 목록 및 선지별 정답/오답 마킹
            let optionsReviewHtml = "";
            if (g.type === "multiple_choice" && g.options && g.options.length > 0) {
                const normUserAns = (g.user_answer || "").trim();
                const normCorrectAns = (g.correct_answer || "").trim();

                const itemsHtml = g.options.map((opt, optIdx) => {
                    const optTrim = opt.trim();
                    // 정답 선지 여부 판정 (전체 일치 또는 "1." 앞번호 일치)
                    const isCorrect = (optTrim === normCorrectAns || (normCorrectAns.length >= 2 && optTrim.startsWith(normCorrectAns.slice(0, 2))));
                    // 사용자가 선택한 선지 여부 판정
                    const isUserPick = (normUserAns && (optTrim === normUserAns || (normUserAns.length >= 2 && optTrim.startsWith(normUserAns.slice(0, 2)))));

                    let itemClass = "review-choice-item";
                    let badgeHtml = "";

                    if (isCorrect && isUserPick) {
                        itemClass += " choice-correct-user";
                        badgeHtml = `<span class="choice-review-badge correct">✔ 정답 (내가 맞힘)</span>`;
                    } else if (isCorrect) {
                        itemClass += " choice-correct";
                        badgeHtml = `<span class="choice-review-badge correct">✔ 모범 정답</span>`;
                    } else if (isUserPick) {
                        itemClass += " choice-wrong-user";
                        badgeHtml = `<span class="choice-review-badge wrong">✘ 내가 고른 오답</span>`;
                    } else {
                        itemClass += " choice-neutral";
                    }

                    return `
                        <div class="${itemClass}">
                            <div class="choice-content">
                                <span class="choice-marker">${optIdx + 1}</span>
                                <span class="choice-text">${escapeHtml(optTrim)}</span>
                            </div>
                            ${badgeHtml}
                        </div>
                    `;
                }).join("");

                optionsReviewHtml = `
                    <div class="review-options-container">
                        <div class="review-options-header">📋 4~5지선다 전체 보기 및 선지별 정·오답 분석</div>
                        <div class="review-options-list">${itemsHtml}</div>
                    </div>
                `;
            }

            card.innerHTML = `
                <div class="q-card-header">
                    <div class="q-num-wrap">
                        <span class="q-badge">Q${g.id}</span>
                        ${resultTag}
                    </div>
                    ${sourceBadge}
                </div>
                <h3 class="q-title">${escapeHtml(g.question)}</h3>
                ${codeSnippetHtml}

                ${optionsReviewHtml}

                <div class="answer-comparison-box">
                    <div class="ans-row">
                        <span class="ans-label user">내가 쓴 답:</span>
                        <span class="ans-text ${g.is_correct ? 'correct-text' : 'wrong-text'}">${escapeHtml(g.user_answer)}</span>
                    </div>
                    <div class="ans-row">
                        <span class="ans-label correct">모범 정답:</span>
                        <span class="ans-text correct-text">${escapeHtml(g.correct_answer)}</span>
                    </div>
                </div>

                <div class="explanation-box">
                    <div class="explanation-title">💡 정답 근거 & 틀린 선지(오답 함정) 완벽 분석</div>
                    <p style="white-space: pre-line; line-height: 1.75;">${escapeHtml(g.explanation)}</p>
                </div>
            `;

            gradedReviewList.appendChild(card);
        });
    }

    // 15. 필터 탭 클릭 이벤트
    filterTabs.forEach(tab => {
        tab.addEventListener("click", () => {
            filterTabs.forEach(t => t.classList.remove("active"));
            tab.classList.add("active");
            const filter = tab.getAttribute("data-filter");
            if (gradedResults) {
                renderGradedCards(gradedResults.graded_questions, filter);
            }
        });
    });

    // 16. [틀린 문제만 다시 풀기]
    retryWrongOnlyBtn.addEventListener("click", () => {
        if (!gradedResults || !currentExam) return;
        const wrongIds = gradedResults.graded_questions.filter(g => !g.is_correct).map(g => g.id);
        const wrongQuestions = currentExam.questions.filter(q => wrongIds.includes(q.id));

        if (wrongQuestions.length === 0) {
            alert("틀린 문제가 없습니다! 완벽하게 마스터하셨습니다.");
            return;
        }

        const wrongExam = {
            ...currentExam,
            exam_title: `[오답 집중 복습] ${currentExam.exam_title}`,
            questions: wrongQuestions,
            time_limit_minutes: Math.max(5, wrongQuestions.length * 2)
        };

        currentExam = wrongExam;
        userAnswers = {};
        startExamSession(wrongExam);
    });

    // 17. [새로운 시험 만들기]
    newExamBtn.addEventListener("click", () => {
        if (confirm("새로운 모의시험을 생성하시겠습니까?")) {
            showView("setup");
        }
    });

    // 18. [인쇄 / PDF 저장]
    printExamBtn.addEventListener("click", () => {
        window.print();
    });

    // 보조 함수: HTML 이스케이프
    function escapeHtml(text) {
        if (!text) return "";
        return String(text)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }
});
