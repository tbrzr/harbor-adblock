import { createSignal, createMemo } from 'solid-js';

import intl from 'panel/common/intl';
import { ConfigDialog } from 'panel/common/ui/ConfigDialog';
import { PasswordInput } from 'panel/common/controls/Input/PasswordInput';
import { PasswordRequirements } from 'panel/install/Setup/blocks';
import {
    hasMinLength,
    hasLowercase,
    hasUppercase,
    hasAllowedAsciiOnly,
    hasNumberOrSpecial,
} from 'panel/install/Setup/helpers/helpers';
import { apiClient } from 'panel/api/fork';
import { addSuccessToast } from 'panel/stores/toasts';
import { extractApiErrorMessage } from 'panel/helpers/api-error';

type Props = {
    open: boolean;
    onClose: () => void;
    onSuccess: (code: string) => void;
};

export const ChangePasswordModal = (props: Props) => {
    const [currentPassword, setCurrentPassword] = createSignal('');
    const [newPassword, setNewPassword] = createSignal('');
    const [confirmPassword, setConfirmPassword] = createSignal('');
    const [processing, setProcessing] = createSignal(false);
    const [error, setError] = createSignal<string | undefined>(undefined);

    const requirements = createMemo(() => {
        const pwd = newPassword();
        const confirmPwd = confirmPassword();
        return {
            minLength: pwd.length > 0 && hasMinLength(pwd),
            allowedChars: pwd.length > 0 && hasAllowedAsciiOnly(pwd) && hasNumberOrSpecial(pwd),
            lowercase: pwd.length > 0 && hasLowercase(pwd),
            uppercase: pwd.length > 0 && hasUppercase(pwd),
            match: pwd.length > 0 && confirmPwd.length > 0 && pwd === confirmPwd,
        };
    });

    const isValid = createMemo(() => {
        const r = requirements();
        return (
            currentPassword().length > 0 &&
            r.minLength &&
            r.allowedChars &&
            r.lowercase &&
            r.uppercase &&
            r.match
        );
    });

    const resetLocal = () => {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setError(undefined);
    };

    const handleClose = () => {
        resetLocal();
        props.onClose();
    };

    const handleSubmit = async () => {
        if (!isValid()) {
            return;
        }

        setProcessing(true);
        setError(undefined);
        try {
            const result = await apiClient.changePassword({
                current_password: currentPassword(),
                new_password: newPassword(),
            });
            addSuccessToast(intl.getMessage('password_changed_success'));
            resetLocal();
            props.onSuccess(result.recovery_code);
        } catch (err) {
            setError(extractApiErrorMessage(err));
        } finally {
            setProcessing(false);
        }
    };

    return (
        <ConfigDialog
            open={props.open}
            title={intl.getMessage('change_password')}
            onClose={handleClose}
            onSubmit={handleSubmit}
            processing={processing()}
            submitDisabled={!isValid()}
            buttonText={intl.getMessage('change_password')}
        >
            <PasswordInput
                id="current_password"
                label={intl.getMessage('current_password_label')}
                autocomplete="current-password"
                value={currentPassword()}
                onChange={(value) => setCurrentPassword(value)}
                errorMessage={error()}
            />

            <PasswordInput
                id="new_password"
                label={intl.getMessage('new_password_label')}
                autocomplete="new-password"
                value={newPassword()}
                onChange={(value) => setNewPassword(value)}
            />

            <PasswordRequirements requirements={requirements()} />

            <PasswordInput
                id="confirm_new_password"
                label={intl.getMessage('confirm_new_password_label')}
                autocomplete="new-password"
                value={confirmPassword()}
                onChange={(value) => setConfirmPassword(value)}
            />
        </ConfigDialog>
    );
};
