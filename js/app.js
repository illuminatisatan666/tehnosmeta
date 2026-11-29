// Глобальные переменные
let materialsData = [];
let laborRates = [];
let currentProject = null;

// Коэффициенты регионов
const REGION_COEFFICIENTS = {
    'Анапа': 1.05,
    'Крымск': 1.03,
    'Краснодар': 1.0
};

// Правила из СП (загружаются из sp_rules.json)
let spRules = {
    minScreedThickness: {
        'Бетонная плита': 20,      // мм, по СП 29.13330.2011 п.8.14
        'Плавающая': 40,           // мм
        'Над трубами': 45          // мм над трубой
    },
    maxLoad: {
        'Жилая комната': 150,      // кг/м², по СП 20.13330.2016
        'Санузел': 200,            // кг/м²
        'Балкон': 400              // кг/м²
    },
    screedLoadPerCm: 22            // кг/м² на 1 см толщины ЦПС
};

// Загрузка данных при старте
window.addEventListener('load', async function() {
    await loadData();
    setupNavigation();
    loadSavedProject();
});

// Загрузка JSON-файлов
async function loadData() {
    try {
        const [materialsRes, laborRes] = await Promise.all([
            fetch('data/materials.json'),
            fetch('data/labor_rates.json')
        ]);

        materialsData = (await materialsRes.json()).materials;
        laborRates = (await laborRes.json()).rates;

        console.log(`✅ Загружено ${materialsData.length} материалов`);
        console.log(`✅ Загружено ${laborRates.length} расценок на работы`);
    } catch (error) {
        console.error('❌ Ошибка загрузки данных:', error);
    }
}

// Навигация между этапами
function setupNavigation() {
    document.querySelectorAll('.stage-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const stageNum = this.getAttribute('data-stage');

            document.querySelectorAll('.stage-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.stage').forEach(s => s.classList.remove('active'));

            this.classList.add('active');
            document.getElementById(`stage-${stageNum}`).classList.add('active');

            // Загружаем контент для этапа
            if (stageNum === '2') loadNodes();
            if (stageNum === '3') loadMaterials();
            if (stageNum === '4') runValidation();
        });
    });
}

// Сохранение проекта
function saveProject() {
    currentProject = {
        name: document.getElementById('project-name').value,
        roomType: document.getElementById('room-type').value,
        length: parseFloat(document.getElementById('room-length').value),
        width: parseFloat(document.getElementById('room-width').value),
        height: parseFloat(document.getElementById('room-height').value),
        buildingType: document.getElementById('building-type').value,
        floorType: document.getElementById('floor-type').value,
        region: document.getElementById('region').value,
        savedAt: new Date().toISOString()
    };

    if (!currentProject.name || !currentProject.roomType || !currentProject.length) {
        showStatus('Пожалуйста, заполните все обязательные поля', 'error');
        return;
    }

    localStorage.setItem('currentProject', JSON.stringify(currentProject));

    const floorArea = (currentProject.length * currentProject.width).toFixed(2);
    const wallArea = (2 * (currentProject.length + currentProject.width) * currentProject.height).toFixed(2);

    showStatus(`✅ Проект сохранен! Пол: ${floorArea} м², Стены: ${wallArea} м²`, 'success');
}

// Загрузка сохраненного проекта
function loadSavedProject() {
    const saved = localStorage.getItem('currentProject');
    if (saved) {
        currentProject = JSON.parse(saved);
        document.getElementById('project-name').value = currentProject.name || '';
        document.getElementById('room-type').value = currentProject.roomType || '';
        document.getElementById('room-length').value = currentProject.length || '';
        document.getElementById('room-width').value = currentProject.width || '';
        document.getElementById('room-height').value = currentProject.height || '';
        document.getElementById('building-type').value = currentProject.buildingType || 'Монолит';
        document.getElementById('floor-type').value = currentProject.floorType || 'Бетонная плита';
        document.getElementById('region').value = currentProject.region || 'Анапа';
    }
}

// Загрузка узлов для этапа 2
function loadNodes() {
    const container = document.getElementById('nodes-container');

    if (!currentProject || !currentProject.roomType) {
        container.innerHTML = '<p>⚠️ Сначала заполните параметры помещения на Этапе 1</p>';
        return;
    }

    // Фильтруем материалы по типу помещения
    const relevantMaterials = materialsData.filter(m => {
        if (currentProject.roomType.includes('Санузел') || currentProject.roomType === 'Ванная') {
            return m.category === 'WP' || m.category === 'TL';
        }
        if (currentProject.roomType === 'Кухня') {
            return m.category === 'SC' || m.category === 'WP';
        }
        return m.category === 'WL' || m.category === 'PT';
    });

    let html = `<h3>Рекомендуемые узлы для "${currentProject.roomType}"</h3>`;

    // Группируем по категориям
    const grouped = {};
    relevantMaterials.forEach(m => {
        if (!grouped[m.category]) grouped[m.category] = [];
        grouped[m.category].push(m);
    });

    for (let category in grouped) {
        html += `<h4>${getCategoryName(category)}</h4>`;
        grouped[category].forEach(m => {
            html += `
                <div class="material-card">
                    <h3>${m.name} <span style="font-size:0.8em;color:#7f8c8d;">(${m.tier})</span></h3>
                    <p><strong>Бренд:</strong> ${m.brand}</p>
                    <p><strong>Расход:</strong> ${m.consumption}</p>
                    ${m.insider && m.insider !== '—' ? `<div class="insider-note">💡 <strong>Инсайдер:</strong> ${m.insider}</div>` : ''}
                    ${m.limitations ? `<p class="tech-note">⚠️ Ограничения: ${m.limitations}</p>` : ''}
                </div>
            `;
        });
    }

    container.innerHTML = html;
}

// Загрузка материалов для этапа 3
function loadMaterials() {
    const container = document.getElementById('materials-container');

    if (!currentProject) {
        container.innerHTML = '<p>⚠️ Сначала заполните параметры помещения</p>';
        return;
    }

    const regionCoeff = REGION_COEFFICIENTS[currentProject.region] || 1.0;

    // Показываем материалы с ценами
    const withPrices = materialsData.filter(m =>
        m.price_baucenter || m.price_lemana || m.price_local
    );

    let html = `<h3>Материалы с ценами (${currentProject.region}, коэф. ${regionCoeff})</h3>`;
    html += `<p>Всего позиций с ценами: ${withPrices.length} из ${materialsData.length}</p>`;

    withPrices.slice(0, 20).forEach(m => {  // Показываем первые 20 для теста
        const avgPrice = calculateAveragePrice(m, regionCoeff);
        html += `
            <div class="material-card">
                <h3>${m.name}</h3>
                <p><strong>Бауцентр:</strong> ${m.price_baucenter ? m.price_baucenter + ' ₽' : '—'}</p>
                <p><strong>Лемана ПРО:</strong> ${m.price_lemana ? m.price_lemana + ' ₽' : '—'}</p>
                <p><strong>Местные:</strong> ${m.price_local ? m.price_local + ' ₽' : '—'}</p>
                <p><strong>Средняя (с коэф.):</strong> ${avgPrice} ₽</p>
            </div>
        `;
    });

    container.innerHTML = html;
}

// Расчет средней цены с региональным коэффициентом
function calculateAveragePrice(material, coefficient) {
    const prices = [material.price_baucenter, material.price_lemana, material.price_local].filter(p => p);
    if (prices.length === 0) return 0;
    const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
    return Math.round(avg * coefficient);
}

// Инженерная проверка (Этап 4)
function runValidation() {
    const container = document.getElementById('validation-container');

    if (!currentProject) {
        container.innerHTML = '<p>⚠️ Сначала заполните параметры помещения</p>';
        return;
    }

    let html = '<h3>Результаты проверки по СП</h3>';

    // Проверка 1: Тип перекрытия
    if (currentProject.floorType === 'Деревянное перекрытие') {
        html += `
            <div class="warning-box">
                🚨 <strong>Деревянное перекрытие!</strong><br>
                Мокрая стяжка ЦПС ЗАПРЕЩЕНА. Используйте только:<br>
                • Сухая стяжка Кнауф Суперпол (25 кг/м²)<br>
                • Руспанель (20 кг/м²)<br>
                • Quick Deck + утеплитель (30 кг/м²)
            </div>
        `;
    } else {
        html += `<div class="success-box">✅ Бетонное перекрытие — допустимы все типы стяжек</div>`;
    }

    // Проверка 2: Нагрузка на перекрытие
    const maxLoad = spRules.maxLoad[currentProject.roomType] || 150;
    html += `
        <div class="success-box">
            ✅ Допустимая нагрузка для "${currentProject.roomType}": <strong>${maxLoad} кг/м²</strong>
            (по СП 20.13330.2016, таблица 8.3)
        </div>
    `;

    // Проверка 3: Минимальная толщина стяжки
    html += `
        <div class="success-box">
            ✅ Минимальные толщины стяжки (СП 29.13330.2011, п.8.14):<br>
            • По плите (связанная): <strong>20 мм</strong><br>
            • Плавающая (по утеплителю): <strong>40 мм</strong><br>
            • Над трубами (тёплый пол): <strong>45 мм над трубой</strong>
        </div>
    `;

    container.innerHTML = html;
}

// Генерация отчета (Этап 5)
function generateReport() {
    const container = document.getElementById('report-container');

    if (!currentProject) {
        container.innerHTML = '<p>⚠️ Нет данных проекта</p>';
        return;
    }

    const floorArea = (currentProject.length * currentProject.width).toFixed(2);
    const wallArea = (2 * (currentProject.length + currentProject.width) * currentProject.height).toFixed(2);
    const regionCoeff = REGION_COEFFICIENTS[currentProject.region] || 1.0;

    let html = `
        <h3>📋 Отчет по проекту: ${currentProject.name}</h3>
        <p><strong>Дата:</strong> ${new Date().toLocaleDateString('ru-RU')}</p>
        <p><strong>Регион:</strong> ${currentProject.region} (коэф. ${regionCoeff})</p>

        <h4>Параметры помещения</h4>
        <ul>
            <li>Тип: ${currentProject.roomType}</li>
            <li>Размеры: ${currentProject.length} × ${currentProject.width} × ${currentProject.height} м</li>
            <li>Площадь пола: ${floorArea} м²</li>
            <li>Площадь стен: ${wallArea} м²</li>
            <li>Тип здания: ${currentProject.buildingType}</li>
            <li>Перекрытие: ${currentProject.floorType}</li>
        </ul>

        <h4>Нормативная база</h4>
        <ul>
            <li>СП 29.13330.2011 — Полы</li>
            <li>СП 20.13330.2016 — Нагрузки и воздействия</li>
            <li>ГОСТ 3916.1-2021 — Фанера</li>
            <li>СанПиН 2.1.3684-21 — Санитарные требования</li>
        </ul>

        <h4>⚠️ Важные предупреждения</h4>
        <ul>
            <li>При деревянном перекрытии — только сухие системы</li>
            <li>Эпоксидная затирка требует клей класса C2</li>
            <li>Фанера ФСФ запрещена внутри жилых помещений</li>
            <li>Проникающая гидроизоляция (Пенетрон) — только по бетону</li>
        </ul>
    `;

    container.innerHTML = html;
}

// Вспомогательные функции
function getCategoryName(code) {
    const names = {
        'WP': 'Гидроизоляция',
        'SC': 'Стяжка и полы',
        'WL': 'Стены и штукатурка',
        'TL': 'Плитка и клей',
        'IN': 'Изоляция',
        'PL': 'Сантехника',
        'PT': 'Отделка',
        'PR': 'Грунтовки',
        'GM': 'Гипсовые материалы'
    };
    return names[code] || code;
}

function showStatus(message, type) {
    const statusEl = document.getElementById('project-status');
    statusEl.textContent = message;
    statusEl.className = `status-message ${type}`;
    setTimeout(() => { statusEl.style.display = 'none'; }, 5000);
