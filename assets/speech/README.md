# Speech Tasks Lab assets

## Audio

The numbered FLAC files are unmodified utterances from the LibriSpeech `dev-clean` split. [OpenSLR SLR12](https://www.openslr.org/12/) distributes the corpus under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The corpus was compiled by Vassil Panayotov, Guoguo Chen, Daniel Povey and Sanjeev Khudanpur from [LibriVox](https://librivox.org/) recordings. [clips.json](clips.json) gives the utterance ID (file stem), corpus reader ID, evaluation group and reference transcription for every bundled utterance. The exercises construct mixtures and apply noise or gain changes in the browser.

`tts-en.flac` and `tts-fa.flac` are examples synthesized with [eSpeak NG](https://github.com/espeak-ng/espeak-ng) at 151 words per minute and resampled to 16 kHz. The English input is “Speech processing connects acoustic signals with language.” The Persian input is «پردازش گفتار، سیگنال‌های صوتی را به زبان پیوند می‌دهد.»

## Speaker verification

The bundled [WeSpeaker ResNet34-LM model](https://huggingface.co/Wespeaker/wespeaker-voxceleb-resnet34-LM/tree/f0c48c298fd835726c27956a5d617bad7115627e) is the original ONNX export from the WeSpeaker project by Hongji Wang and colleagues, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The model was trained on VoxCeleb2 Dev. The accompanying [paper](https://arxiv.org/abs/2210.17016) describes the model and toolkit. The SHA-256 of the model file is `7bb2f06e9df17cdf1ef14ee8a15ab08ed28e8d0ef5054ee135741560df2ec068`.

[ONNX Runtime Web 1.22.0](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0) is distributed under the [MIT license](verification/LICENSE-ONNX-Runtime.txt). Its [third-party notices](verification/ThirdPartyNotices-ONNX-Runtime.txt) accompany the runtime files.

The browser decodes mono audio to 16 kHz and feeds 80 mean-normalized log-Mel filterbank bands (25 ms Hamming frames, 10 ms hop) to the model. Speaker scores are cosine similarities between the model's 256-dimensional outputs. [speaker-features.js](../js/speaker-features.js) implements the front end, cosine similarity and threshold counts. [speaker-model.worker.js](../js/speaker-model.worker.js) runs the model on the device.

To reproduce the small evaluation, run every numbered clip through the worker and form all unordered pairs of different utterances within each split in [clips.json](clips.json). The development and test splits each contain four disjoint readers with three utterances each. For every threshold from −1 to +1 in 0.01 increments, accept scores greater than or equal to that threshold. On the development split, minimize the mean of the false accept and false reject rates. The best grid interval was 0.35–0.41, whose midpoint is 0.38. [evaluation.json](verification/evaluation.json) contains the resulting score distributions rounded to six decimal places.

At 0.38, the separate test set produced 0/54 false accepts and 0/12 false rejects. This exercise covers clean English read speech and shares utterances across multiple trials. It does not estimate general deployment accuracy or accuracy on Persian, noisy speech, or arbitrary devices.
