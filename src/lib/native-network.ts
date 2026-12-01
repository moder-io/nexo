import { requireOptionalNativeModule, type NativeModuleType } from 'expo';
import type { Profile } from './network-api';

export type SmbEntry = { name: string; directory: boolean; size: number };
export type SmbProgress = { id: string; bytes: number; total: number };

type NetworkModule = NativeModuleType<{ onSmbProgress: (progress: SmbProgress) => void }> & {
  sshFingerprint(endpoint: Pick<Profile, 'host' | 'port' | 'user'>): Promise<string>;
  sshVerify(profile: Profile): Promise<void>;
  sshOpen(profile: Profile, cols: number, rows: number): Promise<string>;
  sshShowKeyboard(): Promise<boolean | null>;
  sshResize(id: string, cols: number, rows: number): Promise<void>;
  sshRead(id: string): Promise<{ data: string; closed: boolean }>;
  sshWrite(id: string, data: string): Promise<void>;
  sshClose(id: string): Promise<void>;
  smbList(profile: Profile, path: string[]): Promise<SmbEntry[]>;
  smbMkdir(profile: Profile, path: string[]): Promise<void>;
  smbDownload(profile: Profile, path: string[], transferId: string): Promise<string>;
  smbUpload(profile: Profile, path: string[], documentUri: string, transferId: string): Promise<void>;
};

export const nativeNetwork = requireOptionalNativeModule<NetworkModule>('NexoNetwork');
