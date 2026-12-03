import { CHECKLIST_ITEMS } from '../data/seedData';

export function downloadAiSlopChecklist(): void {
  const lines = [
    '# Foundry by IVO — Architecture Portfolio AI Slop Audit Checklist',
    'From: How to Spot and Fix AI Slop in an Architecture Portfolio (Day 13 Audit)',
    'Website: https://ivostudio.com.ng | Contact: inioluwa@ivostudio.com.ng',
    '',
    'Run through these 6 checks before publishing your architectural portfolio:',
    '',
    ...CHECKLIST_ITEMS.map(
      (item, idx) => `[ ] ${idx + 1}. ${item.title}\n    ${item.detail}\n`
    ),
    '---',
    'Next step: Build and audit your full portfolio in 14 days with Foundry by IVO.',
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'foundry-by-ivo-ai-slop-checklist.md';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
