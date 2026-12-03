const demoAccounts = [
    { email: "ajpcarreon@sscrmnl.edu.ph", password: "1234", role: "student", name: "AJP Carreon" },
    { email: "ajpcarreon@company.com", password: "1234", role: "employer", name: "AJP Carreon" },
    { email: "ajpcarreon@sscr.com", password: "1234", role: "alumni", name: "AJP Carreon" },
    { email: "ajpcarreon.admin.com", password: "1234", role: "admin", name: "Admin Office" }
];

const roleRoutes = {
    student: "index.html",
    employer: "employer.html",
    alumni: "alumni.html",
    admin: "admin.html"
};

const authPages = [
    "login.html",
    "register.html",
    "forgot-password.html",
    "alumni-registration.html",
    "employer-registration.html"
];

const jobs = [
    { initials: "MS", title: "Front-End Developer", company: "Meridian Software", location: "Taguig, Philippines", type: "Full-time", setup: "Hybrid", skills: "JavaScript, HTML, CSS", match: 85, description: "Help build modern web applications and create user-friendly interfaces." },
    { initials: "PC", title: "UI/UX Design Intern", company: "PixelCraft Studio", location: "Makati, Philippines", type: "Internship", setup: "On-site", skills: "Figma, UI Design, Prototyping", match: 78, description: "Work with a product design team to create interfaces for web and mobile products." },
    { initials: "BP", title: "IT Support Intern", company: "BrightPath BPO", location: "Pasig, Philippines", type: "Internship", setup: "On-site", skills: "Troubleshooting, Networking", match: 72, description: "Assist the IT support team with troubleshooting hardware and software issues." },
    { initials: "TN", title: "Software Development Intern", company: "TechNova Solutions", location: "Manila, Philippines", type: "Internship", setup: "Hybrid", skills: "Java, Git, APIs", match: 86, description: "Join our engineering team and gain experience developing real-world applications." },
    { initials: "QT", title: "QA Tester Intern", company: "QuenchTest QA", location: "Pasay, Philippines", type: "Internship", setup: "Remote", skills: "Testing, Reporting, QA", match: 68, description: "Learn software quality assurance, testing procedures, and reporting." },
    { initials: "CW", title: "Junior Web Developer", company: "CloudWorks PH", location: "Quezon City, Philippines", type: "Full-time", setup: "Remote", skills: "HTML, CSS, JavaScript", match: 81, description: "Help maintain and improve modern web applications and services." }
];

const pageSize = 3;
let currentPage = 1;
let filteredJobs = [...jobs];

function readCurrentUser() {
    try {
        const stored = localStorage.getItem("careerMatchUser");
        return stored ? JSON.parse(stored) : null;
    } catch (error) {
        return null;
    }
}

function writeCurrentUser(user) {
    localStorage.setItem("careerMatchUser", JSON.stringify(user));
}

function clearCurrentUser() {
    localStorage.removeItem("careerMatchUser");
}

function getPageName() {
    return window.location.pathname.split("/").pop() || "index.html";
}

function getRoleLabel(role) {
    const labels = {
        student: "Student Account",
        employer: "Employer Account",
        alumni: "SSCR Alumni",
        admin: "Administrator"
    };
    return labels[role] || "Account";
}

function redirectToRole(role) {
    window.location.href = roleRoutes[role] || "login.html";
}

function applyAuthGuard() {
    const pageName = getPageName();
    const currentUser = readCurrentUser();

    if (authPages.includes(pageName)) {
        if (currentUser) {
            redirectToRole(currentUser.role);
        }
        return;
    }

    if (!currentUser) {
        window.location.href = "login.html";
        return;
    }

    const pageRole = document.body.dataset.pageRole;
    if (pageRole && currentUser.role !== pageRole) {
        redirectToRole(currentUser.role);
        return;
    }

    const labelNode = document.querySelector(".account-label");
    if (labelNode) {
        labelNode.textContent = getRoleLabel(currentUser.role);
    }

    const avatarNode = document.querySelector(".avatar");
    if (avatarNode && currentUser.name) {
        const initials = currentUser.name
            .split(" ")
            .map((part) => part[0])
            .slice(0, 2)
            .join("")
            .toUpperCase();
        avatarNode.textContent = initials || currentUser.role.charAt(0).toUpperCase();
    }
}

function bindLogoutButtons() {
    document.querySelectorAll(".logout-button").forEach((button) => {
        button.addEventListener("click", () => {
            clearCurrentUser();
            window.location.href = "login.html";
        });
    });
}

function normalizeDemoEmail(value) {
    return String(value || "").trim().replace(/\s+/g, "").toLowerCase();
}

function handleLoginSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const emailInput = form.querySelector("#login-email");
    const passwordInput = form.querySelector("#login-password");
    const feedback = document.querySelector("#login-feedback");
    const enteredEmail = normalizeDemoEmail(emailInput.value);
    const account = demoAccounts.find((candidate) => normalizeDemoEmail(candidate.email) === enteredEmail && candidate.password === passwordInput.value);

    if (!account) {
        feedback.hidden = false;
        feedback.textContent = "Invalid email or password.";
        feedback.classList.add("error");
        return;
    }

    writeCurrentUser({ email: account.email, role: account.role, name: account.name });
    redirectToRole(account.role);
}

function handleForgotPassword(event) {
    event.preventDefault();
    const email = document.querySelector("#forgot-email");
    const feedback = document.querySelector("#forgot-feedback");
    feedback.hidden = false;
    feedback.textContent = "If an account exists with this email, password reset instructions will be sent.";
    email.value = "";
}

function handleRegistrationSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const statusElement = form.parentElement.querySelector(".verification-banner");
    if (statusElement) {
        statusElement.hidden = false;
        statusElement.querySelector(".status-pill").textContent = "PENDING VERIFICATION";
    }
    form.hidden = true;
}

function createJobCard(job) {
    return `<article class="job-card"><div class="job-top"><div class="company-logo">${job.initials}</div><span class="match">${job.match}% Match</span></div><h3>${job.title}</h3><p class="company">${job.company} · ${job.location}</p><div class="tags"><span>${job.type}</span><span>${job.setup}</span></div><p class="skills-line"><strong>Skills:</strong> ${job.skills}</p><p class="description">${job.description}</p><div class="job-actions"><a href="#all-opportunities" class="view-button">View Details</a><button class="save-button" type="button" aria-label="Save ${job.title}" aria-pressed="false">♡</button></div></article>`;
}

function bindSaveButtons() {
    document.querySelectorAll(".save-button").forEach((button) => {
        button.addEventListener("click", () => {
            const isSaved = button.getAttribute("aria-pressed") === "true";
            button.setAttribute("aria-pressed", String(!isSaved));
            button.textContent = isSaved ? "♡" : "♥";
        });
    });
}

function renderJobs() {
    const recommended = document.querySelector("#recommended-grid");
    const allJobs = document.querySelector("#all-jobs-grid");
    const emptyResults = document.querySelector("#empty-results");
    const resultsCount = document.querySelector("#results-count");
    const start = (currentPage - 1) * pageSize;
    const visibleJobs = filteredJobs.slice(start, start + pageSize);
    recommended.innerHTML = filteredJobs.slice(0, 3).map(createJobCard).join("");
    allJobs.innerHTML = visibleJobs.map(createJobCard).join("");
    emptyResults.hidden = filteredJobs.length !== 0;
    resultsCount.textContent = `${filteredJobs.length} opportunities`;
    renderPagination();
    bindSaveButtons();
}

function renderPagination() {
    const pagination = document.querySelector("#pagination");
    const pageCount = Math.max(1, Math.ceil(filteredJobs.length / pageSize));
    pagination.innerHTML = `<button type="button" data-page="${currentPage - 1}" ${currentPage === 1 ? "disabled" : ""} aria-label="Previous page">&lt;</button>`;
    for (let page = 1; page <= pageCount; page += 1) {
        pagination.innerHTML += `<button type="button" data-page="${page}" class="${page === currentPage ? "active" : ""}" aria-label="Page ${page}">${page}</button>`;
    }
    pagination.innerHTML += `<button type="button" data-page="${currentPage + 1}" ${currentPage === pageCount ? "disabled" : ""} aria-label="Next page">&gt;</button>`;
    pagination.querySelectorAll("button:not(:disabled)").forEach((button) => {
        button.addEventListener("click", () => {
            currentPage = Number(button.dataset.page);
            renderJobs();
            document.querySelector("#all-opportunities")?.scrollIntoView({ behavior: "smooth" });
        });
    });
}

function applySearch(event) {
    event.preventDefault();
    const query = document.querySelector("#job-search").value.trim().toLowerCase();
    filteredJobs = jobs.filter((job) => [job.title, job.company, job.location, job.skills, job.type, job.setup].join(" ").toLowerCase().includes(query));
    currentPage = 1;
    renderJobs();
}

document.addEventListener("DOMContentLoaded", () => {
    applyAuthGuard();
    bindLogoutButtons();

    const loginForm = document.querySelector("#login-form");
    if (loginForm) {
        loginForm.addEventListener("submit", handleLoginSubmit);
    }

    const forgotForm = document.querySelector("#forgot-password-form");
    if (forgotForm) {
        forgotForm.addEventListener("submit", handleForgotPassword);
    }

    document.querySelectorAll("[data-registration-form]").forEach((form) => {
        form.addEventListener("submit", handleRegistrationSubmit);
    });

    const searchForm = document.querySelector("#job-search-form");
    if (searchForm) {
        searchForm.addEventListener("submit", applySearch);
    }

    if (document.querySelector("#recommended-grid")) {
        renderJobs();
    }
});
