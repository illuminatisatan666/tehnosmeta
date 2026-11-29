import openpyxl
import json
import os

# Путь к папке с Excel-файлами
EXCEL_DIR = 'excel'
DATA_DIR = 'data'

# ============================
# ЧАСТЬ 1: Читаем каталог продуктов
# ============================
print("📖 Читаем Бренды_ассортимент_2026.xlsx...")
wb_catalog = openpyxl.load_workbook(os.path.join(EXCEL_DIR, 'Бренды_ассортимент_2026.xlsx'))
sheet_catalog = wb_catalog['Каталог 2026']

materials = {}
for row in sheet_catalog.iter_rows(min_row=2, values_only=True):
    if not row[0]:  # Если нет бренда — пропускаем
        continue

    material_id = row[8]  # Колонка ID (I)
    if not material_id or material_id == 'ID':
        continue

    materials[material_id] = {
        'id': material_id,
        'brand': row[0],  # Бренд
        'category': row[4],  # Категория (WP, SC, TL...)
        'class': row[5],  # Класс (P, C, C2TE...)
        'tier': row[6],  # Уровень (ECO, STD, PRM)
        'name': row[2],  # Название продукта
        'note': row[7],  # Примечание
        'limitations': row[9],  # Ограничения
        'compatibility': row[10],  # Совместимость
        'insider': row[11],  # Толлинг/Инсайдер
        'packaging': row[12],  # Упаковка
        'consumption': row[13],  # Расход
        'site': row[14],  # Сайт бренда
        'price_baucenter': None,
        'price_lemana': None,
        'price_local': None,
        'node': None
    }

print(f"✅ Загружено {len(materials)} продуктов из каталога")

# ============================
# ЧАСТЬ 2: Читаем прайс-лист
# ============================
print("💰 Читаем Master_Price_Book.xlsx...")
wb_price = openpyxl.load_workbook(os.path.join(EXCEL_DIR, 'Master_Price_Book.xlsx'))
sheet_price = wb_price['Материалы_База']

updated_count = 0
for row in sheet_price.iter_rows(min_row=2, values_only=True):
    if not row[0]:
        continue

    material_id = row[0]  # Столбец A — ID
    if material_id in materials:
        materials[material_id]['price_baucenter'] = row[3]  # Цена Бауцентр
        materials[material_id]['price_lemana'] = row[5]  # Цена Лемана ПРО
        materials[material_id]['price_local'] = row[7]  # Цена местные
        materials[material_id]['node'] = row[1]  # Узел
        updated_count += 1

print(f"✅ Обновлено цен для {updated_count} материалов")

# ============================
# ЧАСТЬ 3: Читаем расценки на работы
# ============================
print("🔨 Читаем расценки на работы...")
sheet_labor = wb_price['Расценки_Работы']

labor_rates = []
for row in sheet_labor.iter_rows(min_row=2, values_only=True):
    if not row[0]:
        continue
    labor_rates.append({
        'node': row[0],
        'unit': row[1],
        'price_economy': row[2],
        'price_standard': row[3],
        'price_premium': row[4],
        'comment': row[5]
    })

print(f"✅ Загружено {len(labor_rates)} расценок на работы")

# ============================
# ЧАСТЬ 4: Сохраняем в JSON
# ============================
print("💾 Сохраняем в JSON...")

# Сохраняем материалы
with open(os.path.join(DATA_DIR, 'materials.json'), 'w', encoding='utf-8') as f:
    json.dump({
        'version': '1.0',
        'last_updated': '2026-11-29',
        'total_products': len(materials),
        'products_with_prices': updated_count,
        'materials': list(materials.values())
    }, f, ensure_ascii=False, indent=2)

# Сохраняем расценки на работы
with open(os.path.join(DATA_DIR, 'labor_rates.json'), 'w', encoding='utf-8') as f:
    json.dump({
        'version': '1.0',
        'rates': labor_rates
    }, f, ensure_ascii=False, indent=2)

print("✅ Готово! Файлы сохранены в папку data/")
print(f"📊 Итого: {len(materials)} продуктов, {updated_count} с ценами")python convert_excel.py