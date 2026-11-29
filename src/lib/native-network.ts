import { requireOptionalNativeModule } from 'expo';
import type { Profile } from './network-api';

export type SmbEntry = { name: string; directory: boolean; size: number };

type NetworkModule = {
  sshFingerprint(endpoint: Pick<Profile, 'host' | 'port' | 'user'>): Promise<string>;
  sshVerify(profile: Profile): Promise<void>;
  sshOpen(profile: Profile): Promise<string>;
  sshRead(id: string): Promise<{ data: string; closed: boolean }>;
  sshWrite(id: string, data: string): Promise<void>;
  sshClose(id: string): Promise<void>;
  smbList(profile: Profile, path: string[]): Promise<SmbEntry[]>;
  smbMkdir(profile: Profile, path: string[]): Promise<void>;
  smbDownload(profile: Profile, path: string[]): Promise<string>;
  smbUpload(profile: Profile, path: string[], documentUri: string): Promise<void>;
};

export const nativeNetwork = requireOptionalNativeModule<NetworkModule>('NexoNetwork');
