import React from 'react';
import { MotionDiv } from '../lib/motion';

// 2026-12-15：文案按当前实际能力改写 —— 产品没有「一键导出多种格式」（只能复制文本）、
// 也没有「教学成果评估 / 个性化学习路径建议」；第四张卡改成站内真实存在的「阅读理解」工具。
// 2026-12：与落地页同一套「壹贰叁肆」编辑式清单（细线分隔，不再是渐变卡片墙）。
const features = [
  {
    num: '壹',
    title: '古诗文鉴赏',
    en: 'Classics',
    description: '深度解读诗词意境、逐句赏析古文、辅助理解修辞手法，覆盖中小学常见古诗文篇目。',
  },
  {
    num: '贰',
    title: '教案生成',
    en: 'Lesson Plan',
    description: '说清课题、年级与教学目标，AI 生成结构完整、环节清晰的教案初稿，可复制到自己的文档里继续修改。',
  },
  {
    num: '叁',
    title: '作文批改',
    en: 'Essay Review',
    description: '智能分析文章结构和语言表达，从立意、结构到语言给出具体的修改建议与参考。',
  },
  {
    num: '肆',
    title: '阅读理解',
    en: 'Reading',
    description: '针对任意文本生成分层问题、参考答案与解析，方便准备课堂练习与课后作业。',
  },
];

export const FeatureGrid: React.FC = () => {
  return (
    <section id="features" className="py-20 md:py-28 px-6">
      <div className="max-w-5xl mx-auto">
        <div className="grid md:grid-cols-2 gap-6 md:gap-12 items-end mb-12 md:mb-16">
          <div>
            <div className="font-mono text-xs tracking-[0.2em] text-emerald-700 dark:text-emerald-300 mb-3">01 / CAPABILITIES</div>
            <h2 className="text-3xl md:text-5xl font-black serif-zh leading-tight">
              四大教学场景<br />一站完成
            </h2>
          </div>
          <p className="text-ink-2 leading-relaxed">
            语枢专为语文教育场景打造，覆盖课前备课、课中辅助、课后评估全流程的 AI 智能工具，产出即可使用。
          </p>
        </div>

        <div>
          {features.map((feature, idx) => (
            <MotionDiv
              key={feature.num}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.06 }}
              className="group grid grid-cols-[52px_1fr] md:grid-cols-[88px_minmax(200px,0.85fr)_1.15fr] gap-x-5 gap-y-2 md:gap-x-10 items-start py-7 border-t border-line last:border-b"
            >
              <div className="serif-zh text-3xl md:text-4xl font-bold leading-none text-ink-3 group-hover:text-seal transition-colors" aria-hidden="true">
                {feature.num}
              </div>
              <h3 className="serif-zh text-xl md:text-2xl font-bold leading-snug">
                {feature.title}
                <small className="block font-mono text-[11px] font-semibold tracking-[0.14em] text-ink-3 mt-1.5 uppercase">{feature.en}</small>
              </h3>
              <p className="col-start-2 md:col-start-3 text-ink-2 leading-relaxed text-sm md:text-base">{feature.description}</p>
            </MotionDiv>
          ))}
        </div>
      </div>
    </section>
  );
};
