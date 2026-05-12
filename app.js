/**
 * Main Application Logic - UI Interactions, State Management, and Charting
 */

// Format numbers as Indian Rupee (e.g. ₹12,50,000)
const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0
    }).format(amount);
};

// Parse formatted currency string back to number
const parseCurrency = (str) => {
    const num = String(str).replace(/[^\d.-]/g, '');
    return num ? parseInt(num, 10) : 0;
};

// State Object matching the engine requirements
const state = {
    profile: {
        category: 'individual',
        residentialStatus: 'resident',
        employerType: 'private'
    },
    income: {
        salaryBasic: 0,
        salaryHra: 0,
        salaryOther: 0,
        salaryLtaExempt: 0,
        salaryPt: 0,
        calcHra: false,
        hraCity: 'metro',
        hraRentPaid: 0,
        hpSelfInterest: 0,
        hpLetoutRent: 0,
        hpLetoutTaxes: 0,
        hpLetoutInterest: 0,
        cgStcg111a: 0,
        cgStcgNormal: 0,
        cgLtcg112a: 0,
        cgLtcgNormal: 0,
        businessProfit: 0,
        osSavings: 0,
        osFds: 0
    },
    deductions: {
        sec80c: 0,
        sec80ccd1b: 0,
        sec80ccd2: 0,
        sec80dSelf: 0,
        sec80dParents: 0,
        sec80ddU: 0,
        sec80e: 0,
        sec80g: 0
    }
};

let currentStep = 1;
let chartInstances = {};

// DOM Elements
document.addEventListener('DOMContentLoaded', () => {
    // Initialize Lucide Icons
    lucide.createIcons();

    // Theme Toggle
    const themeBtn = document.getElementById('theme-toggle');
    const htmlClassList = document.documentElement.classList;
    
    // Check local storage for theme
    if (localStorage.getItem('theme') === 'light') {
        htmlClassList.remove('dark');
    }

    themeBtn.addEventListener('click', () => {
        if (htmlClassList.contains('dark')) {
            htmlClassList.remove('dark');
            localStorage.setItem('theme', 'light');
        } else {
            htmlClassList.add('dark');
            localStorage.setItem('theme', 'dark');
        }
        updateChartsTheme();
    });

    // Reset Form
    document.getElementById('reset-btn').addEventListener('click', () => {
        if(confirm("Are you sure you want to reset all inputs?")) {
            sessionStorage.removeItem('taxState');
            window.location.reload();
        }
    });

    // Navigation
    document.querySelectorAll('.step-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const step = parseInt(e.target.dataset.step);
            goToStep(step);
        });
    });

    // HRA Toggle logic
    const hraToggle = document.getElementById('calc_hra_toggle');
    const hraPanel = document.getElementById('hra_calc_panel');
    hraToggle.addEventListener('change', (e) => {
        state.income.calcHra = e.target.checked;
        if(e.target.checked) {
            hraPanel.classList.remove('hidden');
        } else {
            hraPanel.classList.add('hidden');
        }
        calculateAndRender();
    });

    // Auto-calculate 80TTA/TTB based on savings
    const osSavingsInput = document.getElementById('inc_os_savings');
    osSavingsInput.addEventListener('input', () => {
        document.getElementById('ded_80tta').value = osSavingsInput.value;
    });

    // Attach Input Listeners
    attachInputListeners();

    // Load state from session storage
    loadState();

    // Initial Calculation
    calculateAndRender();
    
    // Export Handlers
    document.getElementById('btn-export-pdf').addEventListener('click', exportToPDF);
    document.getElementById('btn-export-csv').addEventListener('click', exportToCSV);
});

window.nextStep = (step) => {
    goToStep(step);
};

function goToStep(step) {
    // Hide all
    document.querySelectorAll('.step-content').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.step-btn').forEach(btn => {
        btn.classList.remove('text-electric', 'border-electric');
        btn.classList.add('text-gray-500', 'border-transparent');
    });

    // Show target
    document.getElementById(`step-${step}`).classList.remove('hidden');
    const targetBtn = document.querySelector(`.step-btn[data-step="${step}"]`);
    targetBtn.classList.remove('text-gray-500', 'border-transparent');
    targetBtn.classList.add('text-electric', 'border-electric');

    currentStep = step;

    if (step === 4) {
        // Need to render charts if entering step 4
        renderCharts();
    }
}

function attachInputListeners() {
    // Profile Selects
    document.getElementById('category').addEventListener('change', (e) => { state.profile.category = e.target.value; calculateAndRender(); });
    document.getElementById('residential_status').addEventListener('change', (e) => { state.profile.residentialStatus = e.target.value; calculateAndRender(); });
    document.getElementById('employer_type').addEventListener('change', (e) => { state.profile.employerType = e.target.value; calculateAndRender(); });

    // Money Inputs
    const moneyInputs = document.querySelectorAll('.money-input');
    moneyInputs.forEach(input => {
        // Format on blur
        input.addEventListener('blur', (e) => {
            const val = parseCurrency(e.target.value);
            e.target.value = new Intl.NumberFormat('en-IN').format(val);
        });

        // Parse on focus to make editing easier
        input.addEventListener('focus', (e) => {
            e.target.value = parseCurrency(e.target.value);
            e.target.select();
        });

        // Calculate on input (debounced implicitly by fast UI)
        input.addEventListener('input', (e) => {
            updateStateFromDOM();
            calculateAndRender();
        });
    });
}

function updateStateFromDOM() {
    // Income
    state.income.salaryBasic = parseCurrency(document.getElementById('inc_salary_basic').value);
    state.income.salaryHra = parseCurrency(document.getElementById('inc_salary_hra').value);
    state.income.salaryOther = parseCurrency(document.getElementById('inc_salary_other').value);
    state.income.salaryLtaExempt = parseCurrency(document.getElementById('inc_salary_lta_exempt').value);
    state.income.salaryPt = parseCurrency(document.getElementById('inc_salary_pt').value);
    state.income.hraCity = document.getElementById('hra_city').value;
    state.income.hraRentPaid = parseCurrency(document.getElementById('hra_rent_paid').value);
    
    state.income.hpSelfInterest = parseCurrency(document.getElementById('inc_hp_self_interest').value);
    state.income.hpLetoutRent = parseCurrency(document.getElementById('inc_hp_letout_rent').value);
    state.income.hpLetoutTaxes = parseCurrency(document.getElementById('inc_hp_letout_taxes').value);
    state.income.hpLetoutInterest = parseCurrency(document.getElementById('inc_hp_letout_interest').value);
    
    state.income.cgStcg111a = parseCurrency(document.getElementById('inc_cg_stcg_111a').value);
    state.income.cgStcgNormal = parseCurrency(document.getElementById('inc_cg_stcg_normal').value);
    state.income.cgLtcg112a = parseCurrency(document.getElementById('inc_cg_ltcg_112a').value);
    state.income.cgLtcgNormal = parseCurrency(document.getElementById('inc_cg_ltcg_normal').value);
    
    state.income.businessProfit = parseCurrency(document.getElementById('inc_business_profit').value);
    state.income.osSavings = parseCurrency(document.getElementById('inc_os_savings').value);
    state.income.osFds = parseCurrency(document.getElementById('inc_os_fds').value);

    // Deductions
    state.deductions.sec80c = parseCurrency(document.getElementById('ded_80c').value);
    state.deductions.sec80ccd1b = parseCurrency(document.getElementById('ded_80ccd1b').value);
    state.deductions.sec80ccd2 = parseCurrency(document.getElementById('ded_80ccd2').value);
    state.deductions.sec80dSelf = parseCurrency(document.getElementById('ded_80d_self').value);
    state.deductions.sec80dParents = parseCurrency(document.getElementById('ded_80d_parents').value);
    state.deductions.sec80ddU = parseCurrency(document.getElementById('ded_80dd_u').value);
    state.deductions.sec80e = parseCurrency(document.getElementById('ded_80e').value);
    state.deductions.sec80g = parseCurrency(document.getElementById('ded_80g').value);

    // Save to session storage
    sessionStorage.setItem('taxState', JSON.stringify(state));
}

function loadState() {
    const saved = sessionStorage.getItem('taxState');
    if (saved) {
        const parsed = JSON.parse(saved);
        Object.assign(state, parsed);
        
        // Populate DOM
        document.getElementById('category').value = state.profile.category;
        document.getElementById('residential_status').value = state.profile.residentialStatus;
        document.getElementById('employer_type').value = state.profile.employerType;

        const populate = (id, val) => document.getElementById(id).value = new Intl.NumberFormat('en-IN').format(val);
        
        populate('inc_salary_basic', state.income.salaryBasic);
        populate('inc_salary_hra', state.income.salaryHra);
        populate('inc_salary_other', state.income.salaryOther);
        populate('inc_salary_lta_exempt', state.income.salaryLtaExempt);
        populate('inc_salary_pt', state.income.salaryPt);
        document.getElementById('calc_hra_toggle').checked = state.income.calcHra;
        if(state.income.calcHra) document.getElementById('hra_calc_panel').classList.remove('hidden');
        document.getElementById('hra_city').value = state.income.hraCity;
        populate('hra_rent_paid', state.income.hraRentPaid);

        populate('inc_hp_self_interest', state.income.hpSelfInterest);
        populate('inc_hp_letout_rent', state.income.hpLetoutRent);
        populate('inc_hp_letout_taxes', state.income.hpLetoutTaxes);
        populate('inc_hp_letout_interest', state.income.hpLetoutInterest);

        populate('inc_cg_stcg_111a', state.income.cgStcg111a);
        populate('inc_cg_stcg_normal', state.income.cgStcgNormal);
        populate('inc_cg_ltcg_112a', state.income.cgLtcg112a);
        populate('inc_cg_ltcg_normal', state.income.cgLtcgNormal);

        populate('inc_business_profit', state.income.businessProfit);
        populate('inc_os_savings', state.income.osSavings);
        populate('inc_os_fds', state.income.osFds);

        populate('ded_80c', state.deductions.sec80c);
        populate('ded_80ccd1b', state.deductions.sec80ccd1b);
        populate('ded_80ccd2', state.deductions.sec80ccd2);
        populate('ded_80d_self', state.deductions.sec80dSelf);
        populate('ded_80d_parents', state.deductions.sec80dParents);
        populate('ded_80dd_u', state.deductions.sec80ddU);
        populate('ded_80e', state.deductions.sec80e);
        populate('ded_80g', state.deductions.sec80g);
        
        document.getElementById('ded_80tta').value = document.getElementById('inc_os_savings').value;
    }
}

let currentResults = null;

function calculateAndRender() {
    if (typeof window.computeTax !== 'function') return; // Engine not loaded yet

    const results = window.computeTax(state);
    currentResults = results;

    // --- Update Live Sidebar ---
    document.getElementById('live_gti').innerText = formatCurrency(results.new.gti); // Usually similar, let's show New Regime GTI
    document.getElementById('live_old_tax').innerText = formatCurrency(results.old.totalLiability);
    document.getElementById('live_new_tax').innerText = formatCurrency(results.new.totalLiability);

    const liveWinner = document.getElementById('live_winner');
    if (results.old.totalLiability < results.new.totalLiability) {
        liveWinner.innerHTML = `✅ Old Regime saves ${formatCurrency(results.new.totalLiability - results.old.totalLiability)}`;
        liveWinner.className = "bg-blue-50 dark:bg-blue-900/20 text-electric p-3 rounded-lg text-center font-medium";
    } else if (results.new.totalLiability < results.old.totalLiability) {
        liveWinner.innerHTML = `✅ New Regime saves ${formatCurrency(results.old.totalLiability - results.new.totalLiability)}`;
        liveWinner.className = "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 p-3 rounded-lg text-center font-medium";
    } else {
        liveWinner.innerHTML = `Both regimes have equal tax`;
        liveWinner.className = "bg-gray-100 dark:bg-charcoal-900 text-gray-600 dark:text-gray-400 p-3 rounded-lg text-center font-medium";
    }

    // --- Update Results Table ---
    const updateRes = (id, val) => document.getElementById(id).innerText = formatCurrency(val);
    
    updateRes('res_old_gti', results.old.gti);
    updateRes('res_new_gti', results.new.gti);
    
    updateRes('res_old_sd', results.old.standardDeduction);
    updateRes('res_new_sd', results.new.standardDeduction);
    
    updateRes('res_old_ded', results.old.chapterVI);
    updateRes('res_new_ded', results.new.chapterVI);
    
    updateRes('res_old_nti', results.old.netTaxable);
    updateRes('res_new_nti', results.new.netTaxable);
    
    updateRes('res_old_tax_normal', results.old.taxNormal);
    updateRes('res_new_tax_normal', results.new.taxNormal);
    
    updateRes('res_old_tax_special', results.old.taxSpecial);
    updateRes('res_new_tax_special', results.new.taxSpecial);
    
    updateRes('res_old_rebate', results.old.rebate);
    updateRes('res_new_rebate', results.new.rebate);
    
    updateRes('res_old_surcharge', results.old.surcharge);
    updateRes('res_new_surcharge', results.new.surcharge);
    
    updateRes('res_old_relief', results.old.relief);
    updateRes('res_new_relief', results.new.relief);
    
    updateRes('res_old_cess', results.old.cess);
    updateRes('res_new_cess', results.new.cess);
    
    updateRes('res_old_total', results.old.totalLiability);
    updateRes('res_new_total', results.new.totalLiability);

    // --- Winner Banner ---
    const winnerBanner = document.getElementById('winner-banner');
    const winnerText = document.getElementById('winner-text');
    const savingsAmount = document.getElementById('savings-amount');
    const winnerEtr = document.getElementById('winner-etr');

    let isNewBetter = results.new.totalLiability <= results.old.totalLiability;
    
    if (isNewBetter) {
        winnerBanner.className = "bg-gradient-to-r from-emerald-500 to-emerald-400 text-white rounded-xl shadow-lg p-6 mb-6 flex flex-col sm:flex-row items-center justify-between";
        winnerText.innerText = "New Regime is Better";
        savingsAmount.innerText = formatCurrency(results.old.totalLiability - results.new.totalLiability);
        
        let etr = results.new.gti > 0 ? (results.new.totalLiability / results.new.gti) * 100 : 0;
        winnerEtr.innerText = etr.toFixed(1) + '%';
    } else {
        winnerBanner.className = "bg-gradient-to-r from-blue-600 to-electric text-white rounded-xl shadow-lg p-6 mb-6 flex flex-col sm:flex-row items-center justify-between";
        winnerText.innerText = "Old Regime is Better";
        savingsAmount.innerText = formatCurrency(results.new.totalLiability - results.old.totalLiability);
        
        let etr = results.old.gti > 0 ? (results.old.totalLiability / results.old.gti) * 100 : 0;
        winnerEtr.innerText = etr.toFixed(1) + '%';
    }

    if (currentStep === 4) {
        renderCharts();
    }
}

function getChartColors() {
    const isDark = document.documentElement.classList.contains('dark');
    return {
        text: isDark ? '#f3f4f6' : '#374151',
        grid: isDark ? '#232338' : '#e5e7eb',
        salary: '#4361EE',
        hp: '#4cc9f0',
        cg: '#f72585',
        business: '#7209b7',
        os: '#f8961e',
        oldRegime: '#4361EE',
        newRegime: '#06D6A0'
    };
}

function updateChartsTheme() {
    if (currentStep === 4 && chartInstances.income && chartInstances.tax) {
        const colors = getChartColors();
        
        chartInstances.income.options.plugins.legend.labels.color = colors.text;
        chartInstances.income.update();

        chartInstances.tax.options.plugins.legend.labels.color = colors.text;
        chartInstances.tax.options.scales.x.ticks.color = colors.text;
        chartInstances.tax.options.scales.y.ticks.color = colors.text;
        chartInstances.tax.options.scales.x.grid.color = colors.grid;
        chartInstances.tax.options.scales.y.grid.color = colors.grid;
        chartInstances.tax.update();
    }
}

function renderCharts() {
    const colors = getChartColors();

    // Income Chart
    const ctxIncome = document.getElementById('incomeChart').getContext('2d');
    if (chartInstances.income) chartInstances.income.destroy();
    
    // Calculate head totals
    const salary = state.income.salaryBasic + state.income.salaryHra + state.income.salaryOther;
    const hp = Math.max(0, (state.income.hpLetoutRent - state.income.hpLetoutTaxes - state.income.hpLetoutInterest) - state.income.hpSelfInterest);
    const cg = state.income.cgStcg111a + state.income.cgStcgNormal + state.income.cgLtcg112a + state.income.cgLtcgNormal;
    const business = state.income.businessProfit;
    const os = state.income.osSavings + state.income.osFds;

    chartInstances.income = new Chart(ctxIncome, {
        type: 'doughnut',
        data: {
            labels: ['Salary', 'House Property', 'Capital Gains', 'Business', 'Other Sources'],
            datasets: [{
                data: [salary, hp, cg, business, os],
                backgroundColor: [colors.salary, colors.hp, colors.cg, colors.business, colors.os],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'right', labels: { color: colors.text, boxWidth: 12 } }
            }
        }
    });

    // Tax Chart
    const ctxTax = document.getElementById('taxChart').getContext('2d');
    if (chartInstances.tax) chartInstances.tax.destroy();

    if (!currentResults) return;

    chartInstances.tax = new Chart(ctxTax, {
        type: 'bar',
        data: {
            labels: ['Old Regime', 'New Regime'],
            datasets: [{
                label: 'Tax Liability',
                data: [currentResults.old.totalLiability, currentResults.new.totalLiability],
                backgroundColor: [colors.oldRegime, colors.newRegime],
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { color: colors.text, callback: function(value) { return '₹' + value / 1000 + 'k'; } },
                    grid: { color: colors.grid }
                },
                x: {
                    ticks: { color: colors.text },
                    grid: { display: false }
                }
            }
        }
    });
}

function exportToPDF() {
    const element = document.getElementById('results-capture');
    const originalBorder = element.style.border;
    // Temp remove border radius for cleaner PDF capture
    element.style.borderRadius = '0px';
    
    html2canvas(element, { scale: 2, useCORS: true, backgroundColor: document.documentElement.classList.contains('dark') ? '#1A1A2E' : '#ffffff' }).then(canvas => {
        element.style.borderRadius = ''; // restore
        
        const imgData = canvas.toDataURL('image/png');
        const pdf = new jspdf.jsPDF('p', 'mm', 'a4');
        const imgProps = pdf.getImageProperties(imgData);
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
        
        pdf.text("Income Tax Computation FY 2025-26", 14, 15);
        pdf.addImage(imgData, 'PNG', 0, 25, pdfWidth, pdfHeight);
        pdf.save('Tax_Computation_FY25_26.pdf');
    });
}

function exportToCSV() {
    if(!currentResults) return;
    
    const rows = [
        ["Income Tax Computation FY 2025-26"],
        [""],
        ["Particulars", "Old Regime", "New Regime"],
        ["Gross Total Income", currentResults.old.gti, currentResults.new.gti],
        ["Standard Deduction", currentResults.old.standardDeduction, currentResults.new.standardDeduction],
        ["Chapter VI-A Deductions", currentResults.old.chapterVI, currentResults.new.chapterVI],
        ["Net Taxable Income", currentResults.old.netTaxable, currentResults.new.netTaxable],
        ["Basic Tax on Normal Income", currentResults.old.taxNormal, currentResults.new.taxNormal],
        ["Tax on Special Rate Income (CG)", currentResults.old.taxSpecial, currentResults.new.taxSpecial],
        ["Rebate u/s 87A", currentResults.old.rebate, currentResults.new.rebate],
        ["Surcharge", currentResults.old.surcharge, currentResults.new.surcharge],
        ["Marginal Relief", currentResults.old.relief, currentResults.new.relief],
        ["Health & Education Cess (4%)", currentResults.old.cess, currentResults.new.cess],
        ["Total Tax Liability", currentResults.old.totalLiability, currentResults.new.totalLiability]
    ];

    let csvContent = "data:text/csv;charset=utf-8,";
    rows.forEach(rowArray => {
        let row = rowArray.join(",");
        csvContent += row + "\r\n";
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "tax_computation_fy25_26.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}
