import intl from 'panel/common/intl';
import { ConfigDialog } from 'panel/common/ui/ConfigDialog';
import { Button } from 'panel/common/ui/Button';
import { CopiedText } from 'panel/common/ui/CopiedText';

import s from './PasswordConfig.module.pcss';

type Props = {
    open: boolean;
    code: string;
    onClose: () => void;
};

/** Shows a freshly (re)issued recovery code exactly once. */
export const RecoveryCodeModal = (props: Props) => (
    <ConfigDialog
        open={props.open}
        title={intl.getMessage('recovery_code_modal_title')}
        onClose={props.onClose}
        onSubmit={props.onClose}
        hideSubmit
        footer={
            <Button variant="primary" onClick={props.onClose}>
                {intl.getMessage('close')}
            </Button>
        }
    >
        <p class={s.modalDesc}>{intl.getMessage('recovery_code_modal_desc')}</p>
        <CopiedText text={props.code} class={s.recoveryCode} />
    </ConfigDialog>
);
