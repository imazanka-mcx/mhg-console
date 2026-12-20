import { MHG_BRANDS as ENGINE_BRANDS, MHG_CONFIG as ENGINE_CONFIG } from '@mcx/inn-code';
import type { BrandEntry, CodeConfig } from '@mcx/inn-code';

/**
 * The brand table the console issues against: the engine's own (B1), with the
 * parent chain pinned to MHG.
 *
 * The chain was renamed MAZ → MHG on 2026-10-24 (migration
 * 20261024210000_chain_code_mhg), and that rename is meant to come from
 * @mcx/inn-code v1.2.0. That tag has never reached GitHub, so the lockfile
 * still resolves the engine to v1.1.0, which says MAZ. Every code issued
 * since then was stamped MAZ, and the shell carried it on to Inspire.
 *
 * The chain code is not part of the inn code, so pinning it here changes no
 * code, only the label. Once the engine says MHG itself this is a no-op.
 */
export const CHAIN_CODE = 'MHG';
export const CHAIN_NAME = 'Maz Hotels Group';

export const MHG_BRANDS: BrandEntry[] = ENGINE_BRANDS.map((b) => ({ ...b, chainCode: CHAIN_CODE }));

export const MHG_CONFIG: CodeConfig = {
  ...ENGINE_CONFIG,
  brands: MHG_BRANDS,
  chains: { [CHAIN_CODE]: CHAIN_NAME },
};
