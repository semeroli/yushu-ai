import React from 'react';
import { ArrowRight } from 'lucide-react';
import { MotionDiv } from '../lib/motion';

interface HeroProps {
  onStartClick: () => void;
  onLearnMore: () => void;
}

export const Hero: React.FC<HeroProps> = ({ onStartClick, onLearnMore }) => {
  return (
    <section className="relative pt-32 pb-16 md:pb-24 px-6 overflow-hidden">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[520px] bg-emerald-600/10 blur-[120px] rounded-full -z-10" aria-hidden="true" />
      <div className="max-w-5xl mx-auto text-center">
        <MotionDiv initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <p className="inline-flex items-center gap-2.5 text-xs font-bold tracking-[0.25em] text-emerald-700 dark:text-emerald-300 mb-7">
            <span className="w-6 h-px bg-emerald-600" aria-hidden="true" />
            YUSHU · CHINESE AI
            <span className="w-6 h-px bg-emerald-600" aria-hidden="true" />
          </p>
          <h1 className="text-[2.6rem] md:text-7xl font-black tracking-tight mb-7 max-w-4xl mx-auto leading-[1.18] serif-zh">
            让每一堂课 <br />
            <span className="text-emerald-700 dark:text-emerald-300">充满智慧之光</span>
          </h1>
          <p className="text-base md:text-xl text-ink-2 mb-10 max-w-2xl mx-auto leading-relaxed">
            语枢 AI 驱动的专业语文教学辅助工具。从古诗词鉴赏到作文批改，从教案生成到阅读理解。
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={onStartClick}
              className="w-full sm:w-auto px-9 py-4 bg-emerald-600 text-white font-bold rounded-lg flex items-center justify-center gap-2 hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-600/15"
            >
              立即开始使用 <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onLearnMore}
              className="w-full sm:w-auto px-8 py-4 bg-surface border border-line-strong text-ink font-bold rounded-lg hover:border-emerald-600 transition-colors"
            >
              了解更多功能
            </button>
          </div>
        </MotionDiv>
      </div>
    </section>
  );
};
