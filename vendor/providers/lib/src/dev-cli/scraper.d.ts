import { CommandLineArguments } from '@/dev-cli/validate';
import { MetaOutput, ProviderMakerOptions } from '..';
export declare function runScraper(providerOptions: ProviderMakerOptions, source: MetaOutput, options: CommandLineArguments): Promise<void>;
