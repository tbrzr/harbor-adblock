import intl from 'panel/common/intl';

import s from '../StatCard/StatCard.module.pcss';
import { StatCard, CARDS_THEME, CARDS_COLORS } from '../StatCard';

type Props = {
    numDnsQueries: number;
    numBlockedFiltering: number;
    numReplacedSafebrowsing: number;
    numReplacedParental: number;
    dnsQueries: number[];
    blockedFiltering: number[];
    replacedSafebrowsing: number[];
    replacedParental: number[];
    timeUnits: string;
};

export const StatCards = (props: Props) => {
    const blockedPercent = () =>
        props.numDnsQueries > 0 ? (props.numBlockedFiltering / props.numDnsQueries) * 100 : 0;
    const threatsPercent = () =>
        props.numDnsQueries > 0 ? (props.numReplacedSafebrowsing / props.numDnsQueries) * 100 : 0;
    const parentalPercent = () =>
        props.numDnsQueries > 0 ? (props.numReplacedParental / props.numDnsQueries) * 100 : 0;

    return (
        <div class={s.statsCards}>
            <StatCard
                value={props.numDnsQueries}
                label={intl.getMessage('dns_query')}
                data={props.dnsQueries}
                timeUnits={props.timeUnits}
                color={CARDS_COLORS.QUERIES}
                cardTheme={CARDS_THEME.QUERIES}
            />
            <StatCard
                value={props.numBlockedFiltering}
                label={intl.getMessage('ads_blocked_card')}
                data={props.blockedFiltering}
                timeUnits={props.timeUnits}
                color={CARDS_COLORS.ADS}
                percentValue={blockedPercent()}
                cardTheme={CARDS_THEME.ADS}
            />
            <StatCard
                value={props.numReplacedSafebrowsing}
                label={intl.getMessage('blocked_threats_chart')}
                data={props.replacedSafebrowsing}
                timeUnits={props.timeUnits}
                color={CARDS_COLORS.THREATS}
                percentValue={threatsPercent()}
                cardTheme={CARDS_THEME.THREATS}
            />
            <StatCard
                value={props.numReplacedParental}
                label={intl.getMessage('stats_adult')}
                data={props.replacedParental}
                timeUnits={props.timeUnits}
                color={CARDS_COLORS.ADULT}
                percentValue={parentalPercent()}
                cardTheme={CARDS_THEME.ADULT}
            />
        </div>
    );
};
