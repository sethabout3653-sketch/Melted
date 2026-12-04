export type AIModelTask = 'chat' | 'text-to-image' | 'image-to-image' | 'image-to-text';

export interface FreeModelInfo {
  id: string;
  name: string;
  owned_by: string;
  context_window: number;
  free: true;
  reasoning?: boolean;
  vision?: boolean;
  verifiedSpace?: boolean;
  task?: AIModelTask;
  accuracyRank?: string;
  description: string;
}

export const AUTO_MODEL_ID = 'auto';

export const IMAGE_GEN_MODELS: FreeModelInfo[] = [
  {
    id: 'auto',
    name: 'Auto (Best Free)',
    owned_by: 'Smart Router',
    context_window: 4096,
    free: true,
    verifiedSpace: true,
    task: 'text-to-image',
    accuracyRank: 'Best Accuracy',
    description: 'Automatically runs FLUX.1-dev first, then FLUX.2-dev, SD 3.5 Large, and FLUX.1-schnell.',
  },
  {
    id: 'black-forest-labs/FLUX.1-dev',
    name: 'FLUX.1 Dev',
    owned_by: 'Black Forest Labs',
    context_window: 4096,
    free: true,
    verifiedSpace: true,
    task: 'text-to-image',
    accuracyRank: 'Highest Prompt Fidelity',
    description: 'Industry-leading open weights model for photorealism, anatomy, lighting, and prompt adherence.',
  },
  {
    id: 'black-forest-labs/FLUX.2-dev',
    name: 'FLUX.2 Dev',
    owned_by: 'Black Forest Labs',
    context_window: 4096,
    free: true,
    verifiedSpace: true,
    task: 'text-to-image',
    accuracyRank: 'Latest Gen Detail',
    description: 'Next-gen FLUX.2 architecture with razor-sharp detail, composition, and typography.',
  },
  {
    id: 'stabilityai/stable-diffusion-3.5-large',
    name: 'Stable Diffusion 3.5 Large',
    owned_by: 'Stability AI',
    context_window: 4096,
    free: true,
    verifiedSpace: true,
    task: 'text-to-image',
    accuracyRank: 'Artistic & Negative Prompt',
    description: 'Flagship 8B SD 3.5 Large supporting explicit negative prompts and fine stylistic control.',
  },
  {
    id: 'black-forest-labs/FLUX.1-schnell',
    name: 'FLUX.1 Schnell (Fast)',
    owned_by: 'Black Forest Labs',
    context_window: 4096,
    free: true,
    verifiedSpace: true,
    task: 'text-to-image',
    accuracyRank: 'Ultra-Fast 4-Step',
    description: 'Lightning-fast 4-step FLUX model for instant high-quality renders.',
  },
  {
    id: 'mrfakename/Z-Image-Turbo',
    name: 'Z-Image Turbo',
    owned_by: 'Tongyi-MAI / HF',
    context_window: 4096,
    free: true,
    verifiedSpace: true,
    task: 'text-to-image',
    accuracyRank: 'Crisp Speed',
    description: 'Fast 9-step Turbo generator for clean lighting and crisp textures.',
  },
];

export const IMAGE_TO_IMAGE_MODELS: FreeModelInfo[] = [
  {
    id: 'auto',
    name: 'Auto (Best Edit Lock)',
    owned_by: 'Smart Router',
    context_window: 4096,
    free: true,
    vision: true,
    verifiedSpace: true,
    task: 'image-to-image',
    accuracyRank: 'Zero Distortion',
    description: 'Automatically picks structure-locked FLUX.1 Kontext Dev, then FLUX.2 Dev and Qwen Image Edit.',
  },
  {
    id: 'black-forest-labs/FLUX.1-Kontext-Dev',
    name: 'FLUX.1 Kontext Dev',
    owned_by: 'Black Forest Labs',
    context_window: 4096,
    free: true,
    vision: true,
    verifiedSpace: true,
    task: 'image-to-image',
    accuracyRank: 'Strict Structure Lock',
    description: 'Instruction-guided image editing that preserves original composition, faces, objects, and proportions.',
  },
  {
    id: 'black-forest-labs/FLUX.2-dev',
    name: 'FLUX.2 Dev (Ref-Locked)',
    owned_by: 'Black Forest Labs',
    context_window: 4096,
    free: true,
    vision: true,
    verifiedSpace: true,
    task: 'image-to-image',
    accuracyRank: 'Exact Aspect Match',
    description: 'Multi-reference image-to-image synthesis locked to exact source dimensions without prompt rewriting.',
  },
  {
    id: 'Qwen/Qwen-Image-Edit',
    name: 'Qwen Image Edit',
    owned_by: 'Qwen / Alibaba',
    context_window: 4096,
    free: true,
    vision: true,
    verifiedSpace: true,
    task: 'image-to-image',
    accuracyRank: 'Precision Text & Semantic Edit',
    description: 'High-accuracy semantic & in-image text editor with faithful instruction following.',
  },
];

export const IMAGE_TO_TEXT_MODELS: FreeModelInfo[] = [
  {
    id: 'auto',
    name: 'Auto (Best Vision)',
    owned_by: 'Smart Router',
    context_window: 32768,
    free: true,
    vision: true,
    verifiedSpace: true,
    task: 'image-to-text',
    accuracyRank: 'Best Accuracy',
    description: 'Combines Gemma 3 / Gemma 4 Vision Spaces, Qwen 2.5 VL, and Florence-2 Large OCR/Caption.',
  },
  {
    id: 'huggingface-projects/gemma-3-12b-it',
    name: 'Gemma 3 12B Vision',
    owned_by: 'Google / HuggingFace',
    context_window: 32768,
    free: true,
    vision: true,
    verifiedSpace: true,
    task: 'image-to-text',
    accuracyRank: 'Visual Q&A & OCR',
    description: 'High-accuracy multimodal visual Q&A, scene analysis, and OCR reading.',
  },
  {
    id: 'huggingface-projects/gemma-4-12b-it',
    name: 'Gemma 4 12B Vision',
    owned_by: 'Google / HuggingFace',
    context_window: 65536,
    free: true,
    vision: true,
    reasoning: true,
    verifiedSpace: true,
    task: 'image-to-text',
    accuracyRank: 'Reasoning Vision',
    description: 'Gemma 4 12B multimodal vision model with deep spatial reasoning.',
  },
  {
    id: 'huggingface-projects/gemma-4-31b-it',
    name: 'Gemma 4 31B Vision',
    owned_by: 'Google / HuggingFace',
    context_window: 131072,
    free: true,
    vision: true,
    reasoning: true,
    verifiedSpace: true,
    task: 'image-to-text',
    accuracyRank: 'Flagship Reasoning',
    description: 'Flagship Gemma 4 31B multimodal vision-language model.',
  },
  {
    id: 'Qwen/Qwen2.5-VL-72B-Instruct',
    name: 'Qwen 2.5 VL 72B',
    owned_by: 'Qwen',
    context_window: 32768,
    free: true,
    vision: true,
    task: 'image-to-text',
    accuracyRank: 'Top OCR & Chart VLM',
    description: '72B vision-language powerhouse (uses HF Router when token configured, auto Space fallback).',
  },
  {
    id: 'prithivMLmods/Florence-2-Image-Caption',
    name: 'Florence-2 Large Caption',
    owned_by: 'Microsoft / HF CPU',
    context_window: 4096,
    free: true,
    vision: true,
    verifiedSpace: true,
    task: 'image-to-text',
    accuracyRank: 'Always-Online CPU',
    description: 'Microsoft Florence-2 Large detailed captioner running on dedicated CPU (zero GPU wait).',
  },
];

export const CURATED_FREE_MODELS: FreeModelInfo[] = [
  {
    id: 'auto',
    name: 'Auto (Best Free)',
    owned_by: 'Smart Router',
    context_window: 32768,
    free: true,
    reasoning: true,
    vision: true,
    verifiedSpace: true,
    description: 'Automatically picks the fastest working free-forever model (and reasoning Spaces when Reasoning is enabled).',
  },
  // Verified Live Free Hugging Face Spaces
  {
    id: 'huggingface-projects/gemma-2-9b-it',
    name: 'Gemma 2 9B IT',
    owned_by: 'Google / HuggingFace',
    context_window: 8192,
    free: true,
    reasoning: true,
    verifiedSpace: true,
    description: 'Fast, reliable free Hugging Face Space model (Default).',
  },
  {
    id: 'huggingface-projects/gemma-2-2b-it',
    name: 'Gemma 2 2B IT',
    owned_by: 'Google / HuggingFace',
    context_window: 8192,
    free: true,
    reasoning: true,
    verifiedSpace: true,
    description: 'Ultra-fast lightweight Gemma 2 model on free Hugging Face Spaces.',
  },
  {
    id: 'huggingface-projects/gemma-4-31b-it',
    name: 'Gemma 4 31B IT',
    owned_by: 'Google / HuggingFace',
    context_window: 131072,
    free: true,
    reasoning: true,
    vision: true,
    verifiedSpace: true,
    description: 'Flagship Gemma 4 31B with native step-by-step thinking and multimodal support.',
  },
  {
    id: 'huggingface-projects/gemma-4-26b-a4b-it',
    name: 'Gemma 4 26B A4B IT',
    owned_by: 'Google / HuggingFace',
    context_window: 131072,
    free: true,
    reasoning: true,
    vision: true,
    verifiedSpace: true,
    description: 'Efficient Gemma 4 MoE model with native reasoning.',
  },
  {
    id: 'huggingface-projects/gemma-4-12b-it',
    name: 'Gemma 4 12B IT',
    owned_by: 'Google / HuggingFace',
    context_window: 65536,
    free: true,
    reasoning: true,
    vision: true,
    verifiedSpace: true,
    description: 'Balanced Gemma 4 12B with native thinking toggle and image understanding.',
  },
  {
    id: 'huggingface-projects/gemma-3-12b-it',
    name: 'Gemma 3 12B IT',
    owned_by: 'Google / HuggingFace',
    context_window: 32768,
    free: true,
    vision: true,
    verifiedSpace: true,
    description: 'Multimodal Gemma 3 12B instruction model on Hugging Face Spaces.',
  },
  {
    id: 'huggingface-projects/gemma-3n-E4B-it',
    name: 'Gemma 3n E4B IT',
    owned_by: 'Google / HuggingFace',
    context_window: 32768,
    free: true,
    vision: true,
    verifiedSpace: true,
    description: 'Compact multimodal Gemma 3n model on Hugging Face Spaces.',
  },
  {
    id: 'huggingface-projects/llama-2-13b-chat',
    name: 'Llama 2 13B Chat',
    owned_by: 'Meta / HuggingFace',
    context_window: 4096,
    free: true,
    verifiedSpace: true,
    description: 'Classic Meta Llama 2 13B Chat running free on Hugging Face Spaces.',
  },
  {
    id: 'huggingface-projects/llama-2-7b-chat',
    name: 'Llama 2 7B Chat',
    owned_by: 'Meta / HuggingFace',
    context_window: 4096,
    free: true,
    verifiedSpace: true,
    description: 'Fast Meta Llama 2 7B Chat running free on Hugging Face Spaces.',
  },
  {
    id: 'openai-fast',
    name: 'GPT-OSS 20B (Free Fallback)',
    owned_by: 'OpenAI / Pollinations Free',
    context_window: 16384,
    free: true,
    reasoning: true,
    verifiedSpace: true,
    description: 'Keyless free-forever open-weight GPT-OSS fallback.',
  },

  // 100+ Free Open-Weight Hugging Face Models (Routed Free Forever)
  { id: 'meta-llama/Llama-3.3-70B-Instruct', name: 'Llama 3.3 70B Instruct', owned_by: 'Meta', context_window: 131072, free: true, reasoning: true, description: 'Meta Llama 3.3 70B open-weight instruct model.' },
  { id: 'meta-llama/Llama-3.2-90B-Vision-Instruct', name: 'Llama 3.2 90B Vision', owned_by: 'Meta', context_window: 131072, free: true, vision: true, description: 'Meta Llama 3.2 90B multimodal model.' },
  { id: 'meta-llama/Llama-3.2-11B-Vision-Instruct', name: 'Llama 3.2 11B Vision', owned_by: 'Meta', context_window: 131072, free: true, vision: true, description: 'Meta Llama 3.2 11B vision-language model.' },
  { id: 'meta-llama/Llama-3.2-3B-Instruct', name: 'Llama 3.2 3B Instruct', owned_by: 'Meta', context_window: 131072, free: true, description: 'Fast compact Llama 3.2 3B model.' },
  { id: 'meta-llama/Llama-3.2-1B-Instruct', name: 'Llama 3.2 1B Instruct', owned_by: 'Meta', context_window: 131072, free: true, description: 'Ultra-light Llama 3.2 1B model.' },
  { id: 'meta-llama/Llama-3.1-405B-Instruct', name: 'Llama 3.1 405B Instruct', owned_by: 'Meta', context_window: 131072, free: true, reasoning: true, description: 'Flagship Llama 3.1 405B open-weight model.' },
  { id: 'meta-llama/Llama-3.1-70B-Instruct', name: 'Llama 3.1 70B Instruct', owned_by: 'Meta', context_window: 131072, free: true, reasoning: true, description: 'Meta Llama 3.1 70B instruct model.' },
  { id: 'meta-llama/Llama-3.1-8B-Instruct', name: 'Llama 3.1 8B Instruct', owned_by: 'Meta', context_window: 131072, free: true, description: 'Fast everyday Llama 3.1 8B model.' },
  { id: 'meta-llama/Llama-4-Maverick-17B-128E-Instruct', name: 'Llama 4 Maverick 17B', owned_by: 'Meta', context_window: 131072, free: true, reasoning: true, vision: true, description: 'Meta Llama 4 Maverick MoE instruct model.' },
  { id: 'meta-llama/Llama-4-Scout-17B-16E-Instruct', name: 'Llama 4 Scout 17B', owned_by: 'Meta', context_window: 131072, free: true, reasoning: true, vision: true, description: 'Meta Llama 4 Scout long-context MoE model.' },
  { id: 'meta-llama/Meta-Llama-3-70B-Instruct', name: 'Llama 3 70B Instruct', owned_by: 'Meta', context_window: 8192, free: true, description: 'Meta Llama 3 70B instruct.' },
  { id: 'meta-llama/Meta-Llama-3-8B-Instruct', name: 'Llama 3 8B Instruct', owned_by: 'Meta', context_window: 8192, free: true, description: 'Meta Llama 3 8B instruct.' },

  { id: 'Qwen/Qwen3-235B-A22B', name: 'Qwen 3 235B A22B', owned_by: 'Qwen', context_window: 131072, free: true, reasoning: true, description: 'Flagship Qwen 3 reasoning MoE model.' },
  { id: 'Qwen/Qwen3-32B', name: 'Qwen 3 32B', owned_by: 'Qwen', context_window: 131072, free: true, reasoning: true, description: 'Qwen 3 32B thinking and chat model.' },
  { id: 'Qwen/Qwen3-30B-A3B', name: 'Qwen 3 30B A3B', owned_by: 'Qwen', context_window: 131072, free: true, reasoning: true, description: 'Fast Qwen 3 30B MoE reasoning model.' },
  { id: 'Qwen/Qwen3-14B', name: 'Qwen 3 14B', owned_by: 'Qwen', context_window: 131072, free: true, reasoning: true, description: 'Balanced Qwen 3 14B reasoning model.' },
  { id: 'Qwen/Qwen3-8B', name: 'Qwen 3 8B', owned_by: 'Qwen', context_window: 131072, free: true, reasoning: true, description: 'Compact Qwen 3 8B thinking model.' },
  { id: 'Qwen/Qwen3-4B', name: 'Qwen 3 4B', owned_by: 'Qwen', context_window: 32768, free: true, reasoning: true, description: 'Fast Qwen 3 4B instruct model.' },
  { id: 'Qwen/Qwen3-1.7B', name: 'Qwen 3 1.7B', owned_by: 'Qwen', context_window: 32768, free: true, description: 'Tiny fast Qwen 3 1.7B model.' },
  { id: 'Qwen/Qwen3.8-27B', name: 'Qwen 3.8 27B', owned_by: 'Qwen', context_window: 131072, free: true, reasoning: true, description: 'Qwen 3.8 27B instruction & reasoning model.' },
  { id: 'Qwen/Qwen2.5-72B-Instruct', name: 'Qwen 2.5 72B Instruct', owned_by: 'Qwen', context_window: 131072, free: true, description: 'Flagship Qwen 2.5 72B model.' },
  { id: 'Qwen/Qwen2.5-32B-Instruct', name: 'Qwen 2.5 32B Instruct', owned_by: 'Qwen', context_window: 131072, free: true, description: 'Qwen 2.5 32B general instruct.' },
  { id: 'Qwen/Qwen2.5-14B-Instruct', name: 'Qwen 2.5 14B Instruct', owned_by: 'Qwen', context_window: 131072, free: true, description: 'Qwen 2.5 14B instruct.' },
  { id: 'Qwen/Qwen2.5-7B-Instruct', name: 'Qwen 2.5 7B Instruct', owned_by: 'Qwen', context_window: 131072, free: true, description: 'Fast Qwen 2.5 7B instruct.' },
  { id: 'Qwen/Qwen2.5-3B-Instruct', name: 'Qwen 2.5 3B Instruct', owned_by: 'Qwen', context_window: 32768, free: true, description: 'Lightweight Qwen 2.5 3B model.' },
  { id: 'Qwen/Qwen2.5-1.5B-Instruct', name: 'Qwen 2.5 1.5B Instruct', owned_by: 'Qwen', context_window: 32768, free: true, description: 'Tiny Qwen 2.5 1.5B model.' },
  { id: 'Qwen/Qwen2.5-0.5B-Instruct', name: 'Qwen 2.5 0.5B Instruct', owned_by: 'Qwen', context_window: 32768, free: true, description: 'Ultra-compact Qwen 2.5 0.5B model.' },
  { id: 'Qwen/Qwen2.5-Coder-32B-Instruct', name: 'Qwen 2.5 Coder 32B', owned_by: 'Qwen', context_window: 131072, free: true, description: 'Coding-focused Qwen 2.5 32B model.' },
  { id: 'Qwen/Qwen2.5-Coder-14B-Instruct', name: 'Qwen 2.5 Coder 14B', owned_by: 'Qwen', context_window: 131072, free: true, description: 'Coding-focused Qwen 2.5 14B model.' },
  { id: 'Qwen/Qwen2.5-Coder-7B-Instruct', name: 'Qwen 2.5 Coder 7B', owned_by: 'Qwen', context_window: 131072, free: true, description: 'Fast Qwen 2.5 Coder 7B model.' },
  { id: 'Qwen/Qwen2.5-Math-72B-Instruct', name: 'Qwen 2.5 Math 72B', owned_by: 'Qwen', context_window: 32768, free: true, reasoning: true, description: 'Math reasoning Qwen 2.5 72B model.' },
  { id: 'Qwen/Qwen2.5-Math-7B-Instruct', name: 'Qwen 2.5 Math 7B', owned_by: 'Qwen', context_window: 32768, free: true, reasoning: true, description: 'Math reasoning Qwen 2.5 7B model.' },
  { id: 'Qwen/QwQ-32B', name: 'QwQ 32B', owned_by: 'Qwen', context_window: 131072, free: true, reasoning: true, description: 'Qwen reasoning specialist model.' },
  { id: 'Qwen/QwQ-32B-Preview', name: 'QwQ 32B Preview', owned_by: 'Qwen', context_window: 32768, free: true, reasoning: true, description: 'QwQ 32B chain-of-thought reasoning preview.' },
  { id: 'Qwen/Qwen2.5-VL-72B-Instruct', name: 'Qwen 2.5 VL 72B', owned_by: 'Qwen', context_window: 32768, free: true, vision: true, description: 'Vision-language Qwen 2.5 72B model.' },
  { id: 'Qwen/Qwen2.5-VL-7B-Instruct', name: 'Qwen 2.5 VL 7B', owned_by: 'Qwen', context_window: 32768, free: true, vision: true, description: 'Vision-language Qwen 2.5 7B model.' },

  { id: 'deepseek-ai/DeepSeek-R1', name: 'DeepSeek R1', owned_by: 'DeepSeek', context_window: 131072, free: true, reasoning: true, description: 'Open-weight DeepSeek R1 reasoning model.' },
  { id: 'deepseek-ai/DeepSeek-R1-0528', name: 'DeepSeek R1 0528', owned_by: 'DeepSeek', context_window: 131072, free: true, reasoning: true, description: 'Updated DeepSeek R1 reasoning release.' },
  { id: 'deepseek-ai/DeepSeek-V3', name: 'DeepSeek V3', owned_by: 'DeepSeek', context_window: 131072, free: true, description: 'DeepSeek V3 general-purpose MoE model.' },
  { id: 'deepseek-ai/DeepSeek-V3-0324', name: 'DeepSeek V3 0324', owned_by: 'DeepSeek', context_window: 131072, free: true, description: 'DeepSeek V3 March checkpoint.' },
  { id: 'deepseek-ai/DeepSeek-V4-Flash-0731', name: 'DeepSeek V4 Flash', owned_by: 'DeepSeek', context_window: 131072, free: true, reasoning: true, description: 'Fast DeepSeek V4 Flash model.' },
  { id: 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B', name: 'DeepSeek R1 Distill Llama 70B', owned_by: 'DeepSeek', context_window: 131072, free: true, reasoning: true, description: 'DeepSeek R1 distilled onto Llama 70B.' },
  { id: 'deepseek-ai/DeepSeek-R1-Distill-Llama-8B', name: 'DeepSeek R1 Distill Llama 8B', owned_by: 'DeepSeek', context_window: 131072, free: true, reasoning: true, description: 'DeepSeek R1 distilled onto Llama 8B.' },
  { id: 'deepseek-ai/DeepSeek-R1-Distill-Qwen-32B', name: 'DeepSeek R1 Distill Qwen 32B', owned_by: 'DeepSeek', context_window: 131072, free: true, reasoning: true, description: 'DeepSeek R1 distilled onto Qwen 32B.' },
  { id: 'deepseek-ai/DeepSeek-R1-Distill-Qwen-14B', name: 'DeepSeek R1 Distill Qwen 14B', owned_by: 'DeepSeek', context_window: 131072, free: true, reasoning: true, description: 'DeepSeek R1 distilled onto Qwen 14B.' },
  { id: 'deepseek-ai/DeepSeek-R1-Distill-Qwen-7B', name: 'DeepSeek R1 Distill Qwen 7B', owned_by: 'DeepSeek', context_window: 131072, free: true, reasoning: true, description: 'DeepSeek R1 distilled onto Qwen 7B.' },
  { id: 'deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B', name: 'DeepSeek R1 Distill Qwen 1.5B', owned_by: 'DeepSeek', context_window: 32768, free: true, reasoning: true, description: 'Compact DeepSeek R1 reasoning model.' },
  { id: 'deepseek-ai/DeepSeek-Coder-V2-Instruct', name: 'DeepSeek Coder V2', owned_by: 'DeepSeek', context_window: 131072, free: true, description: 'DeepSeek Coder V2 programming model.' },
  { id: 'deepseek-ai/deepseek-llm-67b-chat', name: 'DeepSeek LLM 67B Chat', owned_by: 'DeepSeek', context_window: 4096, free: true, description: 'DeepSeek 67B open chat model.' },

  { id: 'google/gemma-4-31B-it', name: 'Gemma 4 31B IT (Hub)', owned_by: 'Google', context_window: 131072, free: true, reasoning: true, vision: true, description: 'Google Gemma 4 31B instruction model.' },
  { id: 'google/gemma-3-27b-it', name: 'Gemma 3 27B IT', owned_by: 'Google', context_window: 131072, free: true, vision: true, description: 'Google Gemma 3 27B multimodal model.' },
  { id: 'google/gemma-3-12b-it', name: 'Gemma 3 12B IT (Hub)', owned_by: 'Google', context_window: 131072, free: true, vision: true, description: 'Google Gemma 3 12B multimodal model.' },
  { id: 'google/gemma-3-4b-it', name: 'Gemma 3 4B IT', owned_by: 'Google', context_window: 131072, free: true, vision: true, description: 'Compact Google Gemma 3 4B model.' },
  { id: 'google/gemma-3-1b-it', name: 'Gemma 3 1B IT', owned_by: 'Google', context_window: 32768, free: true, description: 'Ultra-fast Google Gemma 3 1B model.' },
  { id: 'google/gemma-2-27b-it', name: 'Gemma 2 27B IT', owned_by: 'Google', context_window: 8192, free: true, description: 'Google Gemma 2 27B instruction model.' },
  { id: 'google/gemma-2-9b-it', name: 'Gemma 2 9B IT (Hub)', owned_by: 'Google', context_window: 8192, free: true, description: 'Google Gemma 2 9B instruction model.' },
  { id: 'google/gemma-2-2b-it', name: 'Gemma 2 2B IT (Hub)', owned_by: 'Google', context_window: 8192, free: true, description: 'Google Gemma 2 2B instruction model.' },
  { id: 'google/gemma-1.1-7b-it', name: 'Gemma 1.1 7B IT', owned_by: 'Google', context_window: 8192, free: true, description: 'Google Gemma 1.1 7B instruction model.' },

  { id: 'mistralai/Mistral-Large-Instruct-2411', name: 'Mistral Large 2411', owned_by: 'Mistral AI', context_window: 131072, free: true, description: 'Mistral Large open-weight 123B model.' },
  { id: 'mistralai/Mistral-Small-3.1-24B-Instruct-2503', name: 'Mistral Small 3.1 24B', owned_by: 'Mistral AI', context_window: 131072, free: true, vision: true, description: 'Mistral Small 3.1 24B multimodal model.' },
  { id: 'mistralai/Mistral-Small-24B-Instruct-2501', name: 'Mistral Small 24B', owned_by: 'Mistral AI', context_window: 32768, free: true, description: 'Mistral Small 24B Apache-2.0 model.' },
  { id: 'mistralai/Mistral-Nemo-Instruct-2407', name: 'Mistral Nemo 12B', owned_by: 'Mistral AI', context_window: 131072, free: true, description: 'Mistral Nemo 12B multilingual model.' },
  { id: 'mistralai/Mistral-7B-Instruct-v0.3', name: 'Mistral 7B v0.3', owned_by: 'Mistral AI', context_window: 32768, free: true, description: 'Mistral 7B v0.3 open-weight model.' },
  { id: 'mistralai/Mixtral-8x22B-Instruct-v0.1', name: 'Mixtral 8x22B', owned_by: 'Mistral AI', context_window: 65536, free: true, description: 'Mixtral 8x22B sparse MoE model.' },
  { id: 'mistralai/Mixtral-8x7B-Instruct-v0.1', name: 'Mixtral 8x7B', owned_by: 'Mistral AI', context_window: 32768, free: true, description: 'Mixtral 8x7B sparse MoE model.' },
  { id: 'mistralai/Codestral-22B-v0.1', name: 'Codestral 22B', owned_by: 'Mistral AI', context_window: 32768, free: true, description: 'Mistral Codestral 22B code model.' },
  { id: 'mistralai/Devstral-Small-2505', name: 'Devstral Small 24B', owned_by: 'Mistral AI', context_window: 131072, free: true, description: 'Agentic coding Mistral model.' },
  { id: 'mistralai/Ministral-8B-Instruct-2410', name: 'Ministral 8B', owned_by: 'Mistral AI', context_window: 131072, free: true, description: 'Compact Ministral 8B instruct model.' },

  { id: 'microsoft/Phi-4', name: 'Phi-4 14B', owned_by: 'Microsoft', context_window: 16384, free: true, reasoning: true, description: 'Microsoft Phi-4 14B reasoning model.' },
  { id: 'microsoft/Phi-4-reasoning', name: 'Phi-4 Reasoning', owned_by: 'Microsoft', context_window: 32768, free: true, reasoning: true, description: 'Microsoft Phi-4 step-by-step reasoning model.' },
  { id: 'microsoft/Phi-4-mini-instruct', name: 'Phi-4 Mini 3.8B', owned_by: 'Microsoft', context_window: 131072, free: true, description: 'Compact Microsoft Phi-4 Mini model.' },
  { id: 'microsoft/Phi-3.5-mini-instruct', name: 'Phi-3.5 Mini', owned_by: 'Microsoft', context_window: 131072, free: true, description: 'Fast Microsoft Phi-3.5 Mini model.' },
  { id: 'microsoft/Phi-3.5-MoE-instruct', name: 'Phi-3.5 MoE', owned_by: 'Microsoft', context_window: 131072, free: true, description: 'Microsoft Phi-3.5 Mixture-of-Experts model.' },
  { id: 'microsoft/Phi-3-medium-128k-instruct', name: 'Phi-3 Medium 14B', owned_by: 'Microsoft', context_window: 131072, free: true, description: 'Microsoft Phi-3 Medium 128k context.' },
  { id: 'microsoft/WizardLM-2-8x22B', name: 'WizardLM 2 8x22B', owned_by: 'Microsoft', context_window: 65536, free: true, description: 'Microsoft WizardLM 2 MoE model.' },

  { id: 'HuggingFaceTB/SmolLM2-1.7B-Instruct', name: 'SmolLM2 1.7B', owned_by: 'HuggingFace', context_window: 8192, free: true, description: 'Hugging Face SmolLM2 1.7B instruct.' },
  { id: 'HuggingFaceTB/SmolLM2-360M-Instruct', name: 'SmolLM2 360M', owned_by: 'HuggingFace', context_window: 8192, free: true, description: 'Tiny Hugging Face SmolLM2 360M model.' },
  { id: 'HuggingFaceH4/zephyr-7b-beta', name: 'Zephyr 7B Beta', owned_by: 'HuggingFace H4', context_window: 32768, free: true, description: 'Hugging Face H4 Zephyr 7B chat model.' },
  { id: 'HuggingFaceH4/starchat2-15b-v0.1', name: 'StarChat2 15B', owned_by: 'HuggingFace H4', context_window: 16384, free: true, description: 'Hugging Face StarChat2 coding assistant.' },

  { id: 'openai/gpt-oss-120b', name: 'GPT-OSS 120B', owned_by: 'OpenAI Open', context_window: 131072, free: true, reasoning: true, description: 'OpenAI open-weight 120B reasoning model.' },
  { id: 'openai/gpt-oss-20b', name: 'GPT-OSS 20B', owned_by: 'OpenAI Open', context_window: 131072, free: true, reasoning: true, description: 'OpenAI open-weight 20B reasoning model.' },

  { id: 'zai-org/GLM-4-32B-0414', name: 'GLM-4 32B', owned_by: 'Zhipu AI', context_window: 32768, free: true, description: 'GLM-4 32B open chat model.' },
  { id: 'zai-org/GLM-Z1-32B-0414', name: 'GLM-Z1 32B Thinking', owned_by: 'Zhipu AI', context_window: 32768, free: true, reasoning: true, description: 'GLM-Z1 32B reasoning model.' },
  { id: 'THUDM/glm-4-9b-chat', name: 'GLM-4 9B Chat', owned_by: 'Zhipu AI', context_window: 131072, free: true, description: 'GLM-4 9B open chat model.' },

  { id: 'CohereLabs/c4ai-command-r-plus-08-2024', name: 'Command R+ 104B', owned_by: 'Cohere', context_window: 131072, free: true, description: 'Cohere Command R+ open-weights model.' },
  { id: 'CohereLabs/c4ai-command-r-08-2024', name: 'Command R 32B', owned_by: 'Cohere', context_window: 131072, free: true, description: 'Cohere Command R open-weights model.' },
  { id: 'CohereLabs/c4ai-command-a-03-2025', name: 'Command A 111B', owned_by: 'Cohere', context_window: 131072, free: true, description: 'Cohere Command A enterprise open model.' },

  { id: 'nvidia/Llama-3.1-Nemotron-70B-Instruct-HF', name: 'Nemotron 70B Instruct', owned_by: 'NVIDIA', context_window: 131072, free: true, description: 'NVIDIA Nemotron 70B RLHF model.' },
  { id: 'nvidia/Llama-3.3-Nemotron-Super-49B-v1', name: 'Nemotron Super 49B', owned_by: 'NVIDIA', context_window: 131072, free: true, reasoning: true, description: 'NVIDIA Nemotron 49B reasoning model.' },
  { id: 'nvidia/OpenMath2-Llama3.1-70B', name: 'OpenMath2 70B', owned_by: 'NVIDIA', context_window: 32768, free: true, reasoning: true, description: 'NVIDIA OpenMath2 math solver.' },

  { id: 'allenai/OLMo-2-0325-32B-Instruct', name: 'OLMo 2 32B Instruct', owned_by: 'AllenAI', context_window: 32768, free: true, description: 'Fully open AllenAI OLMo 2 32B model.' },
  { id: 'allenai/OLMo-2-1124-13B-Instruct', name: 'OLMo 2 13B Instruct', owned_by: 'AllenAI', context_window: 32768, free: true, description: 'Fully open AllenAI OLMo 2 13B model.' },
  { id: 'allenai/OLMo-2-1124-7B-Instruct', name: 'OLMo 2 7B Instruct', owned_by: 'AllenAI', context_window: 32768, free: true, description: 'Fully open AllenAI OLMo 2 7B model.' },
  { id: 'allenai/Llama-3.1-Tulu-3-70B', name: 'Tulu 3 70B', owned_by: 'AllenAI', context_window: 131072, free: true, description: 'AllenAI Tulu 3 70B post-trained model.' },

  { id: 'ibm-granite/granite-3.3-8b-instruct', name: 'Granite 3.3 8B Instruct', owned_by: 'IBM', context_window: 131072, free: true, reasoning: true, description: 'IBM Granite 3.3 8B Apache-2.0 model.' },
  { id: 'ibm-granite/granite-3.2-8b-instruct', name: 'Granite 3.2 8B Instruct', owned_by: 'IBM', context_window: 131072, free: true, description: 'IBM Granite 3.2 8B open model.' },
  { id: 'ibm-granite/granite-3.1-8b-instruct', name: 'Granite 3.1 8B Instruct', owned_by: 'IBM', context_window: 131072, free: true, description: 'IBM Granite 3.1 8B open model.' },

  { id: 'NousResearch/Hermes-3-Llama-3.1-70B', name: 'Hermes 3 Llama 70B', owned_by: 'Nous Research', context_window: 131072, free: true, description: 'Nous Hermes 3 70B instruct model.' },
  { id: 'NousResearch/Hermes-3-Llama-3.1-8B', name: 'Hermes 3 Llama 8B', owned_by: 'Nous Research', context_window: 131072, free: true, description: 'Nous Hermes 3 8B instruct model.' },
  { id: 'NousResearch/DeepHermes-3-Llama-3-8B-Preview', name: 'DeepHermes 3 8B', owned_by: 'Nous Research', context_window: 131072, free: true, reasoning: true, description: 'Nous DeepHermes 3 reasoning preview.' },

  { id: '01-ai/Yi-1.5-34B-Chat', name: 'Yi 1.5 34B Chat', owned_by: '01.AI', context_window: 32768, free: true, description: '01.AI Yi 1.5 34B chat model.' },
  { id: '01-ai/Yi-1.5-9B-Chat', name: 'Yi 1.5 9B Chat', owned_by: '01.AI', context_window: 32768, free: true, description: '01.AI Yi 1.5 9B chat model.' },
  { id: 'tiiuae/falcon-180B-chat', name: 'Falcon 180B Chat', owned_by: 'TII', context_window: 2048, free: true, description: 'TII Falcon 180B chat model.' },
  { id: 'tiiuae/Falcon3-10B-Instruct', name: 'Falcon 3 10B Instruct', owned_by: 'TII', context_window: 32768, free: true, description: 'TII Falcon 3 10B instruct model.' },
  { id: 'tiiuae/Falcon3-7B-Instruct', name: 'Falcon 3 7B Instruct', owned_by: 'TII', context_window: 32768, free: true, description: 'TII Falcon 3 7B instruct model.' },
  { id: 'tiiuae/Falcon3-3B-Instruct', name: 'Falcon 3 3B Instruct', owned_by: 'TII', context_window: 32768, free: true, description: 'TII Falcon 3 3B instruct model.' },

  { id: 'internlm/internlm3-8b-instruct', name: 'InternLM3 8B Instruct', owned_by: 'InternLM', context_window: 32768, free: true, reasoning: true, description: 'Shanghai AI Lab InternLM3 8B.' },
  { id: 'internlm/internlm2_5-20b-chat', name: 'InternLM2.5 20B Chat', owned_by: 'InternLM', context_window: 32768, free: true, description: 'InternLM2.5 20B chat model.' },
  { id: 'internlm/internlm2_5-7b-chat', name: 'InternLM2.5 7B Chat', owned_by: 'InternLM', context_window: 32768, free: true, description: 'InternLM2.5 7B chat model.' },

  { id: 'LGAI-EXAONE/EXAONE-3.5-32B-Instruct', name: 'EXAONE 3.5 32B', owned_by: 'LG AI', context_window: 32768, free: true, description: 'LG AI EXAONE 3.5 32B instruct.' },
  { id: 'LGAI-EXAONE/EXAONE-3.5-7.8B-Instruct', name: 'EXAONE 3.5 7.8B', owned_by: 'LG AI', context_window: 32768, free: true, description: 'LG AI EXAONE 3.5 7.8B instruct.' },
  { id: 'LGAI-EXAONE/EXAONE-Deep-32B', name: 'EXAONE Deep 32B', owned_by: 'LG AI', context_window: 32768, free: true, reasoning: true, description: 'LG AI EXAONE Deep reasoning model.' },

  { id: 'upstage/SOLAR-10.7B-Instruct-v1.0', name: 'SOLAR 10.7B Instruct', owned_by: 'Upstage', context_window: 4096, free: true, description: 'Upstage SOLAR 10.7B instruct.' },
  { id: 'openchat/openchat-3.5-0106', name: 'OpenChat 3.5', owned_by: 'OpenChat', context_window: 8192, free: true, description: 'OpenChat 3.5 community model.' },
  { id: 'teknium/OpenHermes-2.5-Mistral-7B', name: 'OpenHermes 2.5 7B', owned_by: 'Teknium', context_window: 8192, free: true, description: 'OpenHermes 2.5 fine-tuned Mistral 7B.' },
  { id: 'cognitivecomputations/dolphin-2.9.3-llama-3-8b', name: 'Dolphin 2.9.3 8B', owned_by: 'Cognitive Computations', context_window: 8192, free: true, description: 'Dolphin 2.9.3 Llama 3 8B.' },
  { id: 'arcee-ai/Virtuoso-Small-v2', name: 'Virtuoso Small v2', owned_by: 'Arcee AI', context_window: 32768, free: true, description: 'Arcee Virtuoso Small v2 model.' },
  { id: 'openbmb/MiniCPM3-4B', name: 'MiniCPM3 4B', owned_by: 'OpenBMB', context_window: 32768, free: true, description: 'OpenBMB MiniCPM3 4B compact model.' },
  { id: 'BAAI/AquilaChat2-34B', name: 'AquilaChat2 34B', owned_by: 'BAAI', context_window: 16384, free: true, description: 'BAAI AquilaChat2 34B open model.' },
  { id: 'baichuan-inc/Baichuan2-13B-Chat', name: 'Baichuan2 13B Chat', owned_by: 'Baichuan', context_window: 4096, free: true, description: 'Baichuan2 13B open chat model.' },
  { id: 'moonshotai/Kimi-K2-Instruct', name: 'Kimi K2 Instruct', owned_by: 'Moonshot AI', context_window: 131072, free: true, reasoning: true, description: 'Moonshot Kimi K2 open-weight model.' },
  { id: 'stepfun-ai/Step-3.5-Flash', name: 'Step 3.5 Flash', owned_by: 'StepFun', context_window: 131072, free: true, reasoning: true, description: 'StepFun Step 3.5 Flash open model.' },
  { id: 'zai-org/GLM-4.5', name: 'GLM-4.5', owned_by: 'Zhipu AI', context_window: 131072, free: true, reasoning: true, description: 'GLM-4.5 open-weight reasoning model.' },
  { id: 'LiquidAI/LFM2-2.6B', name: 'LFM2 2.6B', owned_by: 'Liquid AI', context_window: 32768, free: true, description: 'Liquid AI LFM2 2.6B open model.' },
  { id: 'LiquidAI/LFM2-1.2B', name: 'LFM2 1.2B', owned_by: 'Liquid AI', context_window: 32768, free: true, description: 'Liquid AI LFM2 1.2B compact model.' },
];

let cachedDynamicModels: FreeModelInfo[] | null = null;
let cachedAt = 0;

export async function getAllFreeModels(): Promise<FreeModelInfo[]> {
  if (cachedDynamicModels && Date.now() - cachedAt < 15 * 60 * 1000) {
    return cachedDynamicModels;
  }

  const byId = new Map<string, FreeModelInfo>();
  for (const m of CURATED_FREE_MODELS) {
    byId.set(m.id, m);
  }

  try {
    const res = await fetch(
      'https://huggingface.co/api/models?pipeline_tag=text-generation&sort=downloads&direction=-1&limit=100',
      { signal: AbortSignal.timeout(3500) }
    );
    if (res.ok) {
      const items = (await res.json()) as Array<{ id?: string; likes?: number; downloads?: number }>;
      if (Array.isArray(items)) {
        for (const item of items) {
          const id = String(item?.id || '').trim();
          if (!id || !id.includes('/') || byId.has(id)) continue;
          const [owner, repo] = id.split('/');
          const lower = id.toLowerCase();
          const isReasoning =
            lower.includes('r1') ||
            lower.includes('qwq') ||
            lower.includes('think') ||
            lower.includes('reason') ||
            lower.includes('gemma-4') ||
            lower.includes('qwen3') ||
            lower.includes('phi-4');
          const isVision =
            lower.includes('vision') || lower.includes('-vl') || lower.includes('gemma-3') || lower.includes('gemma-4');
          byId.set(id, {
            id,
            name: repo.replace(/-/g, ' '),
            owned_by: owner,
            context_window: 32768,
            free: true,
            reasoning: isReasoning,
            vision: isVision,
            description: `Open-weight Hugging Face Hub model (${owner}).`,
          });
        }
      }
    }
  } catch {}

  const merged = Array.from(byId.values());
  cachedDynamicModels = merged;
  cachedAt = Date.now();
  return merged;
}
