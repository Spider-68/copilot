# Контракты приложения

Каноничные типы определены в `src/shared/types.ts`.

## Компоненты

- `src/main/session/`: оркестрация сессии, вопросы, ответы и контекст.
- `src/main/providers/`: адаптеры API, проверки соединения и потоковые ответы.
- `src/main/asr/`: скачивание проверенных моделей и Linux sidecar whisper.cpp.
- `src/main/storage/`: SQLite, настройки и зашифрованные секреты.
- `src/main/desktop.ts`: dashboard, overlay и region picker.
- `src/renderer/`: onboarding, dashboard, overlay, picker и захват аудио.

Все исходящие запросы приложения проходят через `NetGuard`. API-ключи не передаются renderer.

## ASR

- CPU sidecar выбирается по `process.arch`; поддерживаются Linux x64 и arm64.
- NVIDIA CUDA sidecar доступен для Linux x64 и скачивается только из соответствующего GitHub Release; CUDA-профиль явно выбирает GPU 0 через параметр whisper.cpp `-dev`, а необходимые runtime-библиотеки CUDA включаются в архив. Совместимый драйвер NVIDIA устанавливается отдельно.
- Архивы проверяются по SHA-256 до распаковки.
- Сервер слушает только `127.0.0.1`; модели хранятся отдельно от файлов приложения.

## Данные и секреты

Пользовательские настройки, SQLite и ресурсы ASR хранятся в каталоге приложения под XDG config home. Ключи шифруются `safeStorage`; при недоступности системного хранилища секрет не сохраняется.
