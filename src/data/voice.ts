// src/data/voice.ts
// 服务端语音合成的共享配置（语音实验室与页面内“朗读本文”共用）。
// 换阿里云 FC 函数时只改这里；字数上限需与后端 TTS_MAX_CHARS 一致。
export const ttsApi = 'https://voice-tts-fkapuiocjy.cn-hongkong.fcapp.run';
export const ttsMaxChars = 800;
