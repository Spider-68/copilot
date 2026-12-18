# Linux ASR assets

## CPU

Для whisper.cpp release `b5454` используются Linux tar.gz архивы:

- x64: `whisper-bin-ubuntu-x64.tar.gz`, SHA-256 `a72becf15d7917f990f6313867a52638b82b7f9ef237fb0c980dac56a135781c`.
- arm64: `whisper-bin-ubuntu-arm64.tar.gz`, SHA-256 `6b95ebfc60447df48e70ef00a73bdc3f41679ed2d01ef465827206a2ff325149`.

Приложение проверяет SHA-256, распаковывает tar.gz через библиотеку `tar` и выставляет право исполнения для `whisper-server`.

## NVIDIA CUDA

В upstream release нет Linux CUDA sidecar. Workflow проекта компилирует его из whisper.cpp `b5454` с CUDA toolkit и публикует в GitHub Release как `whisper-linux-cuda-x64.tar.gz`. Клиент скачивает asset только релиза с той же версией приложения и сверяет GitHub digest до распаковки.

## Модели

Модели загружаются с Hugging Face и проверяются по закреплённым SHA-256:

- base: `60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe`.
- small: `1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b`.
- turbo-q5: `394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2`.
