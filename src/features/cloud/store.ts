import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { lazyStorage } from '../../store/storage';
import type { DriveProblem } from './drive';

/** What this phone knows of its backup in Drive. It is not part of the backup itself. */
export type Cloud = {
  on: boolean;
  /** The account the copies go to. */
  email?: string;
  /** Something changed since the last copy. */
  dirty: boolean;
  lastAt?: number;
  triedAt?: number;
  /** Why the last try failed; none once a copy goes through. */
  problem?: { kind: DriveProblem; text: string };
  /** When the person was last told that the copies stopped. */
  toldAt?: number;
};

export const useCloud = create<Cloud>()(
  persist((): Cloud => ({ on: false, dirty: false }), { name: 'pokedeck-cloud-v1', storage: lazyStorage<Cloud>() }),
);

/** A copy is being sent or restored right now. */
export const useCloudBusy = create<{ busy: boolean }>()(() => ({ busy: false }));
