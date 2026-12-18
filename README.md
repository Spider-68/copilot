# Copilot

[![CI](https://github.com/Magerko/copilot/actions/workflows/ci.yml/badge.svg)](https://github.com/Magerko/copilot/actions/workflows/ci.yml)

Слушает разговор, распознаёт речь локально, замечает вопросы и показывает короткий
ответ в небольшом оверлее — с опорой на загруженные документы. Linux (Arch Linux).

Окна приложения помечаются как защищённые от захвата средствами Electron. Эта функция поддерживается только на Windows и macOS, причём некоторые средства захвата экрана могут её обходить; на Linux защита не действует.

## Возможности
- Локальное распознавание речи (whisper.cpp): аудио не уходит в сеть и не пишется на диск.
- В Linux системный Monitor/Loopback для активного устройства вывода создаётся автоматически через `pactl` (нужен PulseAudio или PipeWire с поддержкой `pactl`).
- Модель ответов на выбор: локальная (Ollama, LM Studio) или облачная по ключу
  (OpenAI, Anthropic, Gemini, AnyModel, любой OpenAI-совместимый). Ключи — через системное хранилище секретов.
- Ответы опираются только на загруженные документы; не найденное помечается `[нет в резюме]`.
- Снимок выделенной области экрана → vision-модель или локальный OCR.
- Оверлей не забирает фокус, автоподстройка высоты, регулируемая прозрачность.
- Сворачивание в трей, аварийная остановка, продолжение прошлой сессии.
- Учёт расхода по платным моделям и лимиты в настройках. Офлайн-режим блокирует внешние вызовы.
- Без аккаунта и своего сервера.

## Скриншоты
![Главный экран](docs/screenshots/dashboard.png)

| Оверлей | Прозрачный фон |
|---|---|
| ![Оверлей](docs/screenshots/overlay-answer.png) | ![Прозрачный](docs/screenshots/overlay-transparent.png) |

| Онбординг | Согласия |
|---|---|
| ![Онбординг](docs/screenshots/onboarding.png) | ![Согласия](docs/screenshots/consent.png) |

| Провайдеры | Приватность |
|---|---|
| ![Провайдеры](docs/screenshots/settings-providers.png) | ![Приватность](docs/screenshots/settings-privacy.png) |

## Первый запуск
1. Язык → звук (микрофон и системный звук) → распознавание (загрузка ≈ 160 МБ).
2. Модель: [Ollama](https://ollama.com) подхватывается сама, иначе — провайдер и ключ.
3. Профиль и документы (PDF/DOCX/TXT).

## Горячие клавиши
| | |
|---|---|
| Показать / скрыть подсказки | `Ctrl+Alt+H` |
| Ответить сейчас | `Ctrl+Alt+Enter` |
| Пауза / продолжить | `Ctrl+Alt+L` |
| Снимок области экрана | `Ctrl+Alt+S` |
| Подробнее | `Ctrl+Alt+E` |
| Аварийная остановка | `Ctrl+Alt+Backspace` |

## Для разработчиков
```bash
npm install
npm test
npm run dev       # разработка
npm run dist      # пакет Arch Linux (.pacman) в release/
npm run dist:dir  # распакованная Linux-сборка в release/linux-unpacked/
```
`npm run dist` запускайте в Linux. Для локальной сборки `.pacman` нужен `fpm` (Ruby gem); релизный workflow устанавливает его автоматически.
Архитектура и решения — в `docs/pipeline/`.

## Контакты
- Telegram: [@magerdev1](https://t.me/magerdev1)
- GitHub: <https://github.com/Magerko/copilot>
