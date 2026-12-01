export const UI_COPY = {
  ru: {
    brand: 'NOCTIS VOICE STUDIO',
    nav: {
      studio: 'Text to Speech',
      library: 'Voice Library',
      characters: 'Characters',
      multilang: 'Multi-Language',
      history: 'Audio History',
      settings: 'Settings',
    },
    apiReady: 'Gemini TTS подключён',
    apiMissing: 'Требуется GEMINI_API_KEY',
    categories: {
      male: 'Мужской голос',
      female: 'Женский голос',
      creature: 'Неизвестное существо',
    },
    intensities: {
      subtle: 'Мягкая',
      moderate: 'Умеренная',
      strong: 'Выраженная',
    },
    statuses: {
      pending: 'Ожидание',
      generating: 'Генерация',
      completed: 'Готово',
      error: 'Ошибка',
    },
  },
  en: {
    brand: 'NOCTIS VOICE STUDIO',
    nav: {
      studio: 'Text to Speech',
      library: 'Voice Library',
      characters: 'Characters',
      multilang: 'Multi-Language',
      history: 'Audio History',
      settings: 'Settings',
    },
    apiReady: 'Gemini TTS Connected',
    apiMissing: 'GEMINI_API_KEY Required',
    categories: {
      male: 'Male Voice',
      female: 'Female Voice',
      creature: 'Unknown Creature',
    },
    intensities: {
      subtle: 'Subtle',
      moderate: 'Moderate',
      strong: 'Strong',
    },
    statuses: {
      pending: 'Pending',
      generating: 'Generating',
      completed: 'Completed',
      error: 'Error',
    },
  },
} as const;
