# Проверка Linux-перехода

Проверки перед выпуском:

- TypeScript: `npm run typecheck`.
- Юнит-тесты: `npm test`.
- Linux package target: `npm run dist` в Linux runner.

Пакет использует `.pacman` target и Linux-метаданные. CPU sidecar поддерживает x64 и arm64; CUDA sidecar предназначен для x64 и требует драйвера NVIDIA.

Ручная проверка перед публикацией: установить пакет на Arch Linux, пройти onboarding, проверить захват доступных аудиоустройств и CPU распознавание; затем повторить GPU-проверку на машине с NVIDIA.
