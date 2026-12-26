import type { Metadata } from 'next';
import { BenchmarkArena } from '@/components/BenchmarkArena';

export const metadata: Metadata = {
  title: 'UAE-MedSafe-100 Red-Team Arena | ShifaClear',
  description:
    'Live deterministic clinical safety benchmark (100 UAE vignettes) with 95% Wilson CIs and side-by-side unguarded LLM ablation.',
};

export default function BenchmarkPage() {
  return <BenchmarkArena />;
}
