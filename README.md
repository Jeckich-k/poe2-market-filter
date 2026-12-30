# PoE 2 Market Filter & Price-Checker

Локальный инструмент для Path of Exile 2, объединяющий:
1. **Автообновляемый `.filter` генератор** — загружает актуальные цены рынка из `poe.ninja` и `api.poe2scout.com`, пересчитывает стоимость в Exalted/Divine и распределяет валюту, руны, Soul Cores, эссенции, фрагменты, Uncut-камни (по `ItemLevel`) и уники (с защитой общих `BaseType` по максимальной цене) по тирам фильтра.
2. **Price-Checker (`Ctrl+C` + Trade2)** — отслеживает скопированные в игре предметы через буфер обмена Windows, мгновенно показывает рыночную оценку и сопоставляет моды с официальным API `pathofexile.com/api/trade2`.
3. **Локальный Web UI (`http://127.0.0.1:3845`)** — настройка порогов тиров, строгости (`soft` / `semi-strict` / `strict` / `very-strict`), таблица рынка и превью `.filter`.

## Быстрый старт

```powershell
npm install
npm run build
npm start
```

После запуска откройте в браузере `http://127.0.0.1:3845`.

### Одноразовая синхронизация фильтра из консоли

```powershell
npm run sync
```

### Автообновление каждый час (Планировщик Windows)

Чтобы фильтр обновлялся каждый час автоматически в фоне (без всплывающего окна консоли и даже при закрытом Web UI):

```powershell
npm run build
npm run schedule:install
```

- Имя задачи в Планировщике заданий Windows: `PoE2MarketFilterHourlySync`
- Лог запусков: `data/auto-sync.log`
- Ручной запуск с логированием: `npm run sync:log`
- Отключение автообновления: `npm run schedule:remove`

Если также запущен локальный Web UI (`npm start`), сервер при старте проверяет актуальность цен и затем обновляет фильтр каждые `autoSyncMinutes` минут (по умолчанию `60`).

### Тесты

```powershell
npm test
```

## Подключение фильтра в Path of Exile 2

1. По умолчанию файл сохраняется в `Documents\My Games\Path of Exile 2\PoE2MarketSync.filter` (и дублируется в локальную папку `output/`).
2. В игре откройте **Options → Game → Item Filter** и выберите `PoE2MarketSync`.
3. После фонового обновления цен нажмите **Reload** рядом с выбором фильтра.
