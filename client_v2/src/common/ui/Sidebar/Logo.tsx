import s from './styles.module.pcss';

type Props = {
    id: string;
};

export const Logo = (_props: Props) => {
    return (
        <svg
            width="160"
            height="24"
            viewBox="0 0 160 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            class={s.logo}
            role="img"
            aria-label="Harbor Adblock"
        >
            <path
                d="M12 3.2 L18.4 5.7 L18.4 11.3 Q18.4 15.9 12 19.6 Q5.6 15.9 5.6 11.3 L5.6 5.7 Z"
                fill="none"
                stroke="#4a7a5c"
                stroke-width="1.5"
                stroke-linejoin="round"
            />
            <line x1="8.6" y1="8.6" x2="15.4" y2="15.4" stroke="#a64a40" stroke-width="1.9" stroke-linecap="round" />
            <line x1="15.4" y1="8.6" x2="8.6" y2="15.4" stroke="#a64a40" stroke-width="1.9" stroke-linecap="round" />
            <text
                x="28"
                y="17"
                font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"
                font-size="14"
                font-weight="600"
                class={s.logoCompany}
            >
                Harbor Adblock
            </text>
        </svg>
    );
};
