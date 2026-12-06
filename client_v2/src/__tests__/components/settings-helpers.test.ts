import { describe, it, expect } from 'vitest';

import { buildStatsConfig, type StatsConfig } from 'panel/components/Settings/helpers';

describe('buildStatsConfig', () => {
    it('returns only the four config fields', () => {
        const state: StatsConfig & Record<string, unknown> = {
            enabled: true,
            interval: 86400000,
            ignored: [],
            ignored_enabled: false,
            processingGetConfig: false,
            processingSetConfig: false,
            processingStats: false,
            processingReset: false,
            customInterval: null as null,
            dnsQueries: [] as unknown[],
            topClients: [] as unknown[],
            avgProcessingTime: 0,
        };
        const result = buildStatsConfig(state);
        expect(result).toEqual({
            enabled: true,
            interval: 86400000,
            ignored: [],
            ignored_enabled: false,
        });
    });

    it('applies overrides', () => {
        const state = {
            enabled: true,
            interval: 86400000,
            ignored: ['x'],
            ignored_enabled: true,
        };
        const result = buildStatsConfig(state, { enabled: false });
        expect(result.enabled).toBe(false);
        expect(result.interval).toBe(86400000);
    });
});
