import { createSignal } from 'solid-js';

import intl from 'panel/common/intl';
import { SettingRow } from 'panel/common/ui/SettingRow';
import { apiClient } from 'panel/api/fork';
import { addErrorToast } from 'panel/stores/toasts';
import { extractApiErrorMessage } from 'panel/helpers/api-error';

import { ChangePasswordModal } from './ChangePasswordModal';
import { RecoveryCodeModal } from './RecoveryCodeModal';

export const PasswordConfig = () => {
    const [changePasswordOpen, setChangePasswordOpen] = createSignal(false);
    const [generatingCode, setGeneratingCode] = createSignal(false);
    const [recoveryCode, setRecoveryCode] = createSignal<string | null>(null);

    const handleChangePasswordSuccess = (code: string) => {
        setChangePasswordOpen(false);
        setRecoveryCode(code);
    };

    const handleGenerateRecoveryCode = async () => {
        setGeneratingCode(true);
        try {
            const result = await apiClient.generateRecoveryCode();
            setRecoveryCode(result.recovery_code);
        } catch (error) {
            addErrorToast({ error: new Error(extractApiErrorMessage(error)) });
        } finally {
            setGeneratingCode(false);
        }
    };

    return (
        <>
            <SettingRow
                variant="link"
                id="change_password"
                title={intl.getMessage('change_password')}
                description={intl.getMessage('change_password_desc')}
                onClick={() => setChangePasswordOpen(true)}
            />

            <SettingRow
                variant="link"
                id="recovery_code"
                title={intl.getMessage('generate_recovery_code')}
                description={intl.getMessage('recovery_code_desc')}
                disabled={generatingCode()}
                onClick={handleGenerateRecoveryCode}
                divider
            />

            <ChangePasswordModal
                open={changePasswordOpen()}
                onClose={() => setChangePasswordOpen(false)}
                onSuccess={handleChangePasswordSuccess}
            />

            <RecoveryCodeModal
                open={!!recoveryCode()}
                code={recoveryCode() ?? ''}
                onClose={() => setRecoveryCode(null)}
            />
        </>
    );
};
