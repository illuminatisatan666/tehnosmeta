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

// Загрузка при старте
window.addEventListener('load', function() {
    setupNavigation();
    loadSavedProject();
    loadData(); // Загружаем данные, но не блокируем интерфейс
});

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

// Загрузка данных (не блокирует работу)
async function loadData() {
    try {
        const materialsRes = await fetch('data/materials.json');
        if (materialsRes.ok) {
            const materialsJson = await materialsRes.json();
            materialsData = materialsJson.materials || [];
            console.log(`✅ Загружено ${materialsData.length} материалов`);
        } else {
            console.log('⚠️ materials.json не найден, используем заглушку');
        }

        const laborRes = await fetch('data/labor_rates.json');
        if (laborRes.ok) {
            const laborJson = await laborRes.json();
            laborRates = laborJson.rates || [];
            console.log(`✅ Загружено ${laborRates.length} расценок`);
        } else {
            console.log('⚠️ labor_rates.json не найден');
        }
    } catch (error) {
        console.log('⚠️ Данные не загружены, работаем в демо-режиме');
    }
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

    // Валидация
    if (!currentProject.name || !currentProject.roomType || !currentProject.length || !currentProject.width) {
        showStatus('❌ Заполните название, тип помещения и размеры', 'error');
        return;
    }

    // Сохранение в LocalStorage
    localStorage.setItem('currentProject', JSON.stringify(currentProject));

    // Расчет площадей
    const floorArea = (currentProject.length * currentProject.width).toFixed(2);
    const wallArea = (2 * (currentProject.length + currentProject.width) * currentProject.height).toFixed(2);

    showStatus(`✅ Проект сохранен! Пол: ${floorArea} м², Стены: ${wallArea} м²`, 'success');

    console.log('Проект сохранен:', currentProject);
}

// Загрузка сохраненного проекта
function loadSavedProject() {
    const saved = localStorage.getItem('currentProject');
    if (saved) {
        try {
            currentProject = JSON.parse(saved);
            document.getElementById('project-name').value = currentProject.name || '';
            document.getElementById('room-type').value = currentProject.roomType || '';
            document.getElementById('room-length').value = currentProject.length || '';
            document.getElementById('room-width').value = currentProject.width || '';
            document.getElementById('room-height').value = currentProject.height || '';
            document.getElementById('building-type').value = currentProject.buildingType || 'Монолит';
            document.getElementById('floor-type').value = currentProject.floorType || 'Бетонная плита';
            document.getElementById('region').value = currentProject.region || 'Анапа';
            console.log('✅ Загружен сохраненный проект');
        } catch (e) {
            console.log('❌ Ошибка загрузки сохраненного проекта');
        }
    }
}

// Загрузка узлов для этапа 2
function loadNodes() {
    const container = document.getElementById('nodes-container');

    if (!currentProject || !currentProject.roomType) {
        container.innerHTML = '<p style="color: #e74c3c;">⚠️ Сначала заполните параметры помещения на Этапе 1 и нажмите "Сохранить проект"</p>';
        return;
    }

    if (materialsData.length === 0) {
        container.innerHTML = `
            <h3>Рекомендуемые узлы для "${currentProject.roomType}"</h3>
            <div style="background: #fff3cd; padding: 15px; border-radius: 5px; margin: 15px 0;">
                <strong>⚠️ База материалов ещё не загружена</strong><br>
                Для полноценной работы нужно запустить Python-скрипт конвертации Excel в JSON.<br>
                Пока показываем демо-данные.
            </div>
            <div class="material-card">
                <h3>Демо: ГИ пола (Ceresit CL 51)</h3>
                <p>Расход: 1.5 кг/м²</p>
                <p>Цена: 650 ₽/кг</p>
            </div>
        `;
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
        container.innerHTML = '<p style="color: #e74c3c;">⚠️ Сначала заполните параметры помещения</p>';
        return;
    }

    const regionCoeff = REGION_COEFFICIENTS[currentProject.region] || 1.0;

    if (materialsData.length === 0) {
        container.innerHTML = `
            <h3>Материалы (${currentProject.region}, коэф. ${regionCoeff})</h3>
            <div style="background: #fff3cd; padding: 15px; border-radius: 5px; margin: 15px 0;">
                <strong>⚠️ База материалов ещё не загружена</strong><br>
                Запустите Python-скрипт для конвертации Excel в JSON.
            </div>
        `;
        return;
    }

    const withPrices = materialsData.filter(m =>
        m.price_baucenter || m.price_lemana || m.price_local
    );

    let html = `<h3>Материалы с ценами (${currentProject.region}, коэф. ${regionCoeff})</h3>`;
    html += `<p>Всего позиций с ценами: ${withPrices.length} из ${materialsData.length}</p>`;

    withPrices.slice(0, 20).forEach(m => {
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

// Расчет средней цены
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
        container.innerHTML = '<p style="color: #e74c3c;">⚠️ Сначала заполните параметры помещения</p>';
        return;
    }

    let html = '<h3>Результаты проверки по СП</h3>';

    // Проверка типа перекрытия
    if (currentProject.floorType === 'Деревянное перекрытие') {
        html += `
            <div class="warning-box">
                🚨 <strong>Деревянное перекрытие!</strong><br>
                Мокрая стяжка ЦПС ЗАПРЕЩЕНА. Используйте только:<br>