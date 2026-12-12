import { Caption } from '@/providers/captions';
import { IndividualEmbedRunnerOptions } from '@/runners/individualRunner';
import { ProviderRunnerOptions } from '@/runners/runner';
export declare function addOpenSubtitlesCaptions(captions: Caption[], ops: ProviderRunnerOptions | IndividualEmbedRunnerOptions, media: string): Promise<Caption[]>;
