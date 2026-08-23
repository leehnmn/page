// ==========================================================================
// 1. 단일 진실 공급원 (Single Source of Truth) 상태 객체
// ==========================================================================
//ㄴ당너ㅗ아너아너안
// GitHub API 연동을 위한 사용자 이름 상수
const GITHUB_USERNAME = "leehnmn"; 

// 애플리케이션의 모든 전역 상태를 집중 관리하는 객체
const appState = {
  // [테마] 로컬 스토리지 또는 OS 기본 다크모드 설정을 감지하여 초기화
  theme: localStorage.getItem("theme") || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
  
  // [GitHub 프로젝트 데이터 및 UI 상태]
  projects: [],           // API에서 받아온 레포지토리 원본 목록
  selectedLanguage: "all", // 현재 선택된 언어 필터 ('all' 또는 특정 언어명)
  fetchStatus: "idle",    // API 통신 상태 ('idle' | 'loading' | 'success' | 'error' | 'empty')
  errorMessage: "",       // API 요청 실패 시 노출할 에러 메시지

  // [문의 폼 상태]
  formValues: { name: "", email: "", message: "" }, // 입력 필드 값
  formErrors: { name: "", email: "", message: "" }, // 각 필드별 유효성 검사 에러 메시지
  formStatus: "idle"                                // 폼 제출 상태 ('idle' | 'success')
};

// ==========================================================================
// 2. 상태 렌더러 (State -> DOM Update)
//    - appState 변경에 따라 실제 DOM을 갱신하는 렌더링 함수 모음
// ==========================================================================

// --------------------------------------------------------------------------
// 2-1. 테마 렌더링
// --------------------------------------------------------------------------
const themeToggleBtn = document.querySelector("#theme-toggle");

/**
 * appState.theme 값을 기반으로 data-theme 속성, 토글 버튼 아이콘, 로컬 스토리지를 업데이트합니다.
 */
const renderTheme = () => {
  document.documentElement.setAttribute("data-theme", appState.theme);
  themeToggleBtn.textContent = appState.theme === "dark" ? "☀️" : "🌙";
  localStorage.setItem("theme", appState.theme);
};

// --------------------------------------------------------------------------
// 2-2. 프로젝트 목록 및 언어 필터 버튼 렌더링
// --------------------------------------------------------------------------
const projectsContainer = document.querySelector("#projects-container");
const filterContainer = document.querySelector("#filter-container");

/**
 * appState.fetchStatus 및 선택된 필터 조건에 따라 프로젝트 영역 UI를 렌더링합니다.
 */
const renderProjects = () => {
  // [1단계: 로딩 중 UI]
  if (appState.fetchStatus === "loading") {
    projectsContainer.innerHTML = `
      <div class="state-box">
        <div class="spinner"></div>
        <p>GitHub에서 프로젝트를 가져오는 중입니다...</p>
      </div>
    `;
    return;
  }

  // [2단계: 에러 발생 UI (다시 시도 버튼 이벤트 바인딩 포함)]
  if (appState.fetchStatus === "error") {
    projectsContainer.innerHTML = `
      <div class="state-box">
        <p style="color: var(--error); margin-bottom: 1.25rem;">${appState.errorMessage}</p>
        <button id="retry-btn" class="btn btn-secondary">다시 시도</button>
      </div>
    `;
    document.querySelector("#retry-btn").addEventListener("click", fetchRepositories);
    return;
  }

  // [3단계: 선택된 언어에 따른 데이터 필터링]
  const filteredProjects = appState.selectedLanguage === "all"
    ? appState.projects
    : appState.projects.filter(p => (p.language || "Other") === appState.selectedLanguage);

  // [4단계: 데이터 없음(빈 목록) UI]
  if (filteredProjects.length === 0) {
    projectsContainer.innerHTML = `
      <div class="state-box">
        <p>표시할 프로젝트가 없습니다.</p>
      </div>
    `;
    return;
  }

  // [5단계: 성공 상태 - 프로젝트 카드 렌더링]
  projectsContainer.innerHTML = filteredProjects.map(({ name, description, html_url, stargazers_count, language }) => `
    <article class="project-card">
      <div class="project-header">
        <h3>${name}</h3>
        <p class="project-desc">${description || "등록된 프로젝트 설명이 없습니다."}</p>
      </div>
      <div>
        <div class="project-meta">
          <span>● ${language || "기타"}</span>
          <span>★ ${stargazers_count}</span>
        </div>
        <a href="${html_url}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" style="width: 100%; text-align: center;">저장소 방문</a>
      </div>
    </article>
  `).join("");
};

/**
 * 가져온 프로젝트 목록에서 중복 없는 프로그래밍 언어 목록을 추출하여 필터 버튼을 렌더링합니다.
 */
const renderFilterButtons = () => {
  const languages = ["all", ...new Set(appState.projects.map(p => p.language || "Other"))];

  filterContainer.innerHTML = languages.map(lang => `
    <button class="filter-btn ${appState.selectedLanguage === lang ? "active" : ""}" data-lang="${lang}">
      ${lang.toUpperCase()}
    </button>
  `).join("");
};

// --------------------------------------------------------------------------
// 2-3. 폼 유효성 검사 및 피드백 렌더링
// --------------------------------------------------------------------------
/**
 * 폼 필드의 에러 메시지와 성공 피드백 메시지를 DOM에 반영합니다.
 */
const renderFormValidation = () => {
  const fields = ["name", "email", "message"];
  
  // 각 입력 필드의 에러 텍스트 및 invalid 클래스 토글
  fields.forEach(field => {
    const inputEl = document.querySelector(`#user-${field}`);
    const errorEl = document.querySelector(`#${field}-error`);
    
    errorEl.textContent = appState.formErrors[field];
    if (appState.formErrors[field]) {
      inputEl.classList.add("invalid");
    } else {
      inputEl.classList.remove("invalid");
    }
  });

  // 제출 성공 피드백 표시
  const feedbackEl = document.querySelector("#form-feedback");
  if (appState.formStatus === "success") {
    feedbackEl.style.color = "var(--success)";
    feedbackEl.textContent = "성공적으로 메시지가 전송되었습니다!";
  } else {
    feedbackEl.textContent = "";
  }
};

// ==========================================================================
// 3. 비동기 데이터 통신 (Async/Await & Error Handling)
// ==========================================================================

/**
 * GitHub API를 호출하여 최근 업데이트 순으로 상위 12개 레포지토리를 가져옵니다.
 */
const fetchRepositories = async () => {
  appState.fetchStatus = "loading";
  renderProjects();

  try {
    const response = await fetch(`https://api.github.com/users/${GITHUB_USERNAME}/repos?sort=updated&per_page=12`);

    // GitHub API 레이트 리밋 (시간당 60회 초과) 처리
    if (response.status === 403) {
      throw new Error("GitHub API 요청 한도를 초과했습니다 (시간당 60회). 잠시 후 다시 시도해 주세요.");
    }
    if (!response.ok) {
      throw new Error("프로젝트 데이터를 가져오는 데 실패했습니다.");
    }

    const data = await response.json();
    
    if (data.length === 0) {
      appState.fetchStatus = "empty";
    } else {
      appState.projects = data;
      appState.fetchStatus = "success";
      renderFilterButtons(); // 프로젝트 기반 언어 필터 버튼 구성
    }
  } catch (error) {
    appState.fetchStatus = "error";
    appState.errorMessage = error.message;
  } finally {
    renderProjects(); // 최종 상태(성공/에러/빈데이터)에 맞춘 렌더링
  }
};

// ==========================================================================
// 4. 이벤트 바인딩 (Event Handlers)
// ==========================================================================

// --------------------------------------------------------------------------
// 4-1. 테마 토글 버튼 클릭 이벤트
// --------------------------------------------------------------------------
themeToggleBtn.addEventListener("click", () => {
  appState.theme = appState.theme === "dark" ? "light" : "dark";
  renderTheme();
});

// --------------------------------------------------------------------------
// 4-2. 모바일 햄버거 메뉴 및 네비게이션 링크 클릭 이벤트
// --------------------------------------------------------------------------
const header = document.querySelector("#header");
const hamburger = document.querySelector("#hamburger");
const navMenu = document.querySelector("#nav-menu");
const scrollTopBtn = document.querySelector("#scroll-top");

// 햄버거 메뉴 열기/닫기 토글
hamburger.addEventListener("click", () => {
  const isExpanded = hamburger.getAttribute("aria-expanded") === "true";
  hamburger.setAttribute("aria-expanded", !isExpanded);
  navMenu.classList.toggle("active");
});

// 네비게이션 링크 클릭 시 모바일 메뉴 자동 닫기
document.querySelectorAll(".nav-link").forEach(link => {
  link.addEventListener("click", () => {
    navMenu.classList.remove("active");
    hamburger.setAttribute("aria-expanded", "false");
  });
});

// --------------------------------------------------------------------------
// 4-3. 윈도우 스크롤 이벤트 (헤더 스타일 변경 & 맨 위로 가기 버튼 노출)
// --------------------------------------------------------------------------
window.addEventListener("scroll", () => {
  // 60px 이상 스크롤 시 헤더에 배경/그림자 스타일 적용
  if (window.scrollY > 60) {
    header.classList.add("scrolled");
  } else {
    header.classList.remove("scrolled");
  }

  // 300px 이상 스크롤 시 '맨 위로 가기' 버튼 노출
  if (window.scrollY > 300) {
    scrollTopBtn.classList.add("visible");
  } else {
    scrollTopBtn.classList.remove("visible");
  }
});

// 맨 위로 부드럽게 스크롤 이동
scrollTopBtn.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// --------------------------------------------------------------------------
// 4-4. 언어 필터 버튼 클릭 이벤트 (이벤트 위임 패턴)
// --------------------------------------------------------------------------
filterContainer.addEventListener("click", (e) => {
  if (!e.target.classList.contains("filter-btn")) return;
  
  appState.selectedLanguage = e.target.dataset.lang;
  renderFilterButtons();
  renderProjects();
});

// --------------------------------------------------------------------------
// 4-5. 문의 폼 유효성 검사 및 제출 이벤트
// --------------------------------------------------------------------------
const contactForm = document.querySelector("#contact-form");
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 개별 입력값에 대한 유효성을 검사합니다.
 */
const validateField = (name, value) => {
  if (!value.trim()) return "해당 필드를 입력해 주세요.";
  if (name === "email" && !emailRegex.test(value.trim())) return "올바른 이메일 형식이 아닙니다.";
  return "";
};

// 실시간 입력(input) 시 상태 갱신 및 유효성 검사
["user-name", "user-email", "user-message"].forEach(id => {
  const inputEl = document.querySelector(`#${id}`);
  const fieldName = inputEl.name;

  inputEl.addEventListener("input", (e) => {
    appState.formValues[fieldName] = e.target.value;
    appState.formErrors[fieldName] = validateField(fieldName, e.target.value);
    appState.formStatus = "idle";
    renderFormValidation();
  });
});

// 폼 최종 제출(submit) 처리
contactForm.addEventListener("submit", (e) => {
  e.preventDefault();

  // 모든 필드 일괄 재검증
  const nameError = validateField("name", appState.formValues.name);
  const emailError = validateField("email", appState.formValues.email);
  const messageError = validateField("message", appState.formValues.message);

  appState.formErrors = { name: nameError, email: emailError, message: messageError };

  // 에러가 없을 경우 폼 초기화 및 성공 상태 전환
  if (!nameError && !emailError && !messageError) {
    appState.formStatus = "success";
    contactForm.reset();
    appState.formValues = { name: "", email: "", message: "" };
  } else {
    appState.formStatus = "idle";
  }

  renderFormValidation();
});

// ==========================================================================
// 5. 부가 인터랙션 (Intersection Observer & 타이핑 효과)
// ==========================================================================

// --------------------------------------------------------------------------
// 5-1. 스크롤 등장 애니메이션 (Intersection Observer)
// --------------------------------------------------------------------------
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add("in-view");
    }
  });
}, { threshold: 0.2 });

document.querySelectorAll(".section-observe").forEach(el => observer.observe(el));

// --------------------------------------------------------------------------
// 5-2. Hero 영역 텍스트 타이핑 애니메이션
// --------------------------------------------------------------------------
const typingTarget = document.querySelector("#typing-text");
const typingText = "이현민 입니다.";
let charIndex = 0;

/**
 * 90ms 간격으로 한 글자씩 출력하는 재귀형 타이핑 함수
 */
const runTypingEffect = () => {
  if (charIndex < typingText.length) {
    typingTarget.textContent += typingText.charAt(charIndex);
    charIndex++;
    setTimeout(runTypingEffect, 90);
  }
};

// ==========================================================================
// 6. 초기 실행 (Initialization)
// ==========================================================================
renderTheme();       // 저장된 테마 적용
fetchRepositories(); // GitHub 레포지토리 로드
runTypingEffect();   // 타이핑 애니메이션 시작
