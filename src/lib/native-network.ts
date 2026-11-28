import { requireOptionalNativeModule } from 'expo';
import type { Profile } from './network-api';

export type SshTask = 'system' | 'disk' | 'memory' | 'update';
export type SshResult = { exitCode: number; output: string; truncated: boolean };
export type SmbEntry = { name: string; directory: boolean; size: number };

type NetworkModule = {
  ssh(profile: Profile, task: SshTask): Promise<SshResult>;
  smbList(profile: Profile, path: string[]): Promise<SmbEntry[]>;
  smbMkdir(profile: Profile, path: string[]): Promise<void>;
  smbDownload(profile: Profile, path: string[]): Promise<string>;
  smbUpload(profile: Profile, path: string[], fileUri: string): Promise<void>;
};

export const nativeNetwork = requireOptionalNativeModule<NetworkModule>('NexoNetwork');
