document.addEventListener('DOMContentLoaded', () => {
    const socket = io();

    // --- Element Selectors ---
    const sunIcon = document.getElementById('sun-icon-wrapper');
    const moonIcon = document.getElementById('moon-icon-wrapper');
    const lightText = document.getElementById('light-text');
    const buzzerStatus = document.getElementById('buzzer-status');
    const buzzerStatusDay = document.getElementById('buzzer-status-day');
    const feedChickenBtn = document.getElementById('feed-chicken-btn');
    const waterCowBtn = document.getElementById('water-cow-btn');
    const notificationBar = document.getElementById('notification-bar');
    const feedChickenCountEl = document.getElementById('feed-chicken-count');
    const waterCowCountEl = document.getElementById('water-cow-count');
    const servoLogTable = document.getElementById('ir-log-body');

    const MAX_DATA_POINTS = 20;
    let gasChart, ntcTempChart;

    // --- Theme Management ---
    const setTheme = (theme) => {
        if (theme === 'dark') {
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');
            if (sunIcon) sunIcon.style.transform = 'translateX(-100%)';
            if (moonIcon) moonIcon.style.transform = 'translateX(-100%)';
            if(lightText) lightText.textContent = 'Malam';
            if(buzzerStatus) buzzerStatus.style.display = 'block';
            if(buzzerStatusDay) buzzerStatusDay.style.display = 'none';
        } else {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('theme', 'light');
            if (moonIcon) moonIcon.style.transform = 'translateX(0)';
            if (sunIcon) sunIcon.style.transform = 'translateX(0)';
            if(lightText) lightText.textContent = 'Siang';
            if(buzzerStatus) buzzerStatus.style.display = 'none';
            if(buzzerStatusDay) buzzerStatusDay.style.display = 'block';
        }
        updateAllChartThemes();
    };

    // --- Chart.js Setup ---
    const createChart = (ctx, label, lightColor, darkColor) => {
        const isDark = document.documentElement.classList.contains('dark');
        return new Chart(ctx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: label,
                    data: [],
                    borderColor: isDark ? darkColor.border : lightColor.border,
                    backgroundColor: isDark ? darkColor.bg : lightColor.bg,
                    borderWidth: 2, fill: true, tension: 0.4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: { ticks: { display: false }, grid: { display: false } },
                    y: { 
                        beginAtZero: true, 
                        ticks: { color: isDark ? '#94a3b8' : '#64748b' },
                        grid: { color: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)' }
                    }
                },
                plugins: { legend: { display: false } }
            }
        });
    };

    const updateAllChartThemes = () => {
        const isDark = document.documentElement.classList.contains('dark');
        const tickColor = isDark ? '#94a3b8' : '#64748b';
        const gridColor = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)';

        if (gasChart) {
            const gasColors = { light: { border: '#10b981', bg: 'rgba(16, 185, 129, 0.2)' }, dark: { border: '#34d399', bg: 'rgba(52, 211, 153, 0.2)' } };
            gasChart.options.scales.y.ticks.color = tickColor;
            gasChart.options.scales.y.grid.color = gridColor;
            gasChart.data.datasets[0].borderColor = isDark ? gasColors.dark.border : gasColors.light.border;
            gasChart.data.datasets[0].backgroundColor = isDark ? gasColors.dark.bg : gasColors.light.bg;
            gasChart.update();
        }
        if (ntcTempChart) {
            const ntcTempColors = { light: { border: '#ef4444', bg: 'rgba(239, 68, 68, 0.2)' }, dark: { border: '#f87171', bg: 'rgba(248, 113, 113, 0.2)' } };
            ntcTempChart.options.scales.y.ticks.color = tickColor;
            ntcTempChart.options.scales.y.grid.color = gridColor;
            ntcTempChart.data.datasets[0].borderColor = isDark ? ntcTempColors.dark.border : ntcTempColors.light.border;
            ntcTempChart.data.datasets[0].backgroundColor = isDark ? ntcTempColors.dark.bg : ntcTempColors.light.bg;
            ntcTempChart.update();
        }
    };

    const initCharts = () => {
        const gasChartCtx = document.getElementById('gas-chart')?.getContext('2d');
        const ntcTempChartCtx = document.getElementById('ntc-temp-chart')?.getContext('2d');

        if (gasChartCtx) {
            const gasColors = { light: { border: '#10b981', bg: 'rgba(16, 185, 129, 0.2)' }, dark: { border: '#34d399', bg: 'rgba(52, 211, 153, 0.2)' } };
            gasChart = createChart(gasChartCtx, 'Gas Level', gasColors.light, gasColors.dark);
        }
        if (ntcTempChartCtx) {
            const ntcTempColors = { light: { border: '#ef4444', bg: 'rgba(239, 68, 68, 0.2)' }, dark: { border: '#f87171', bg: 'rgba(248, 113, 113, 0.2)' } };
            ntcTempChart = createChart(ntcTempChartCtx, 'NTC Temperature', ntcTempColors.light, ntcTempColors.dark);
        }
    };

    const updateChartData = (chart, value) => {
        if (!chart) return;
        const now = new Date();
        const label = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
        chart.data.labels.push(label);
        chart.data.datasets[0].data.push(value);
        if (chart.data.labels.length > MAX_DATA_POINTS) {
            chart.data.labels.shift();
            chart.data.datasets[0].data.shift();
        }
        chart.update();
    };

    // --- WebSocket Event Handlers ---
    const connectionStatus = document.getElementById('connection-status');

    socket.on('status', (status) => {
        if (status.isConnected) {
            connectionStatus?.classList.remove('bg-red-500', 'bg-gray-400');
            connectionStatus?.classList.add('bg-green-500');
            connectionStatus?.setAttribute('title', `Connected to ${status.portName}`);
        } else {
            connectionStatus?.classList.remove('bg-green-500', 'bg-gray-400');
            connectionStatus?.classList.add('bg-red-500');
            connectionStatus?.setAttribute('title', 'Disconnected');
            showNotification('Connection to device lost.', 'error');
        }
    });

    socket.on('sensorData', (sensorData) => {
        console.log("Received sensorData:", sensorData); // Added log
        const cdsValueEl = document.getElementById('cds-value');
        const doorStatusEl = document.getElementById('door-status');
        const irSensorValueEl = document.getElementById('ir-sensor-value');

        if (sensorData.A1 && cdsValueEl) cdsValueEl.textContent = sensorData.A1;
        if (sensorData.gas) updateChartData(gasChart, parseFloat(sensorData.gas));
        if (sensorData.tempNTC) updateChartData(ntcTempChart, parseFloat(sensorData.tempNTC));
        if (sensorData.light) setTheme(sensorData.light === '0' ? 'dark' : 'light');

        if (doorStatusEl && sensorData.servoPos) {
            doorStatusEl.textContent = sensorData.servoPos === '90' ? 'Terbuka' : 'Tertutup';
        }

        if (irSensorValueEl && sensorData.irState) {
            irSensorValueEl.textContent = sensorData.irState;
        }
    });

    socket.on('feedCountUpdate', (counts) => {
        if (feedChickenCountEl) feedChickenCountEl.textContent = counts.chicken;
        if (waterCowCountEl) waterCowCountEl.textContent = counts.cow;
    });

    socket.on('servoLogUpdate', (logs) => {
        updateServoLogTable(logs);
    });

    socket.on('notification', (notif) => showNotification(notif.message, notif.type));

    // --- DOM Event Handlers ---
    feedChickenBtn?.addEventListener('click', () => sendFeedCommand('chicken'));
    waterCowBtn?.addEventListener('click', () => sendFeedCommand('cow'));

    // --- Helper Functions ---
    function sendFeedCommand(animal) {
        fetch(`/feed/${animal}`, { method: 'POST' })
            .then(res => res.json())
            .then(data => {
                if (data.success) {
                    showNotification(`${animal.charAt(0).toUpperCase() + animal.slice(1)} feed command sent.`, 'success');
                } else {
                    showNotification('Failed to send feed command.', 'error');
                }
            });
    }

    function updateServoLogTable(logs) {
        if (!servoLogTable) return;
        servoLogTable.innerHTML = ''; // Clear existing rows
        logs.forEach(log => {
            const row = document.createElement('tr');
            row.className = 'border-b border-slate-200 dark:border-slate-600 last:border-b-0';
            const activity = log.servoPos === '90' ? 'Pintu Terbuka' : 'Pintu Tertutup';
            row.innerHTML = `
                <td class="py-2 px-4 text-sm text-slate-700 dark:text-slate-300">${log.time}</td>
                <td class="py-2 px-4 text-sm text-slate-700 dark:text-slate-300">${activity}</td>
            `;
            servoLogTable.appendChild(row);
        });
    }

    async function fetchInitialServoLog() {
        if (!servoLogTable) return;
        try {
            const response = await fetch('/servo-log');
            if (response.ok) {
                const logs = await response.json();
                updateServoLogTable(logs);
            }
        } catch (error) {
            console.error('Error fetching servo log:', error);
        }
    }

    let notificationTimeout;
    function showNotification(message, type = 'success') {
        if (!notificationBar) return;
        clearTimeout(notificationTimeout);
        notificationBar.textContent = message;
        notificationBar.className = `fixed bottom-5 right-5 text-white py-3 px-5 rounded-lg shadow-lg transition-opacity duration-300 opacity-100 pointer-events-auto ${type === 'error' ? 'bg-red-600' : 'bg-green-600'}`;
        notificationTimeout = setTimeout(() => {
            notificationBar.classList.remove('opacity-100');
        }, 4000);
    }

    // --- Initial Setup ---
    const initialTheme = localStorage.getItem('theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    setTheme(initialTheme);
    initCharts();
    fetchInitialServoLog();
});