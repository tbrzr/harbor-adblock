import { createMemo, createSignal, Show } from 'solid-js';
import { createForm, setValue, getValue } from '@modular-forms/solid';
import cn from 'clsx';

import intl from 'panel/common/intl';
import theme from 'panel/lib/theme';
import { AuthLayout } from 'panel/common/ui/AuthLayout';
import { Input } from 'panel/common/controls/Input';
import { PasswordInput } from 'panel/common/controls/Input/PasswordInput';
import { Button } from 'panel/common/ui/Button';
import { CopiedText } from 'panel/common/ui/CopiedText';
import { PasswordRequirements } from 'panel/install/Setup/blocks';
import {
    hasMinLength,
    hasLowercase,
    hasUppercase,
    hasAllowedAsciiOnly,
    hasNumberOrSpecial,
} from 'panel/install/Setup/helpers/helpers';
import { validateRequiredValue, validatePasswordLength } from 'panel/helpers/validators';
import { HTML_PAGES } from 'panel/helpers/constants';
import { apiClient } from 'panel/api/fork';
import { addErrorToast } from 'panel/stores/toasts';
import { extractApiErrorMessage } from 'panel/helpers/api-error';

import styles from './styles.module.pcss';

type ResetFormValues = {
    username: string;
    recovery_code: string;
    password: string;
    confirm_password: string;
};

export const ForgotPassword = () => {
    const [resetForm, { Form, Field }] = createForm<ResetFormValues>({
        validateOn: 'change',
    });
    const [processing, setProcessing] = createSignal(false);
    const [recoveryCode, setRecoveryCode] = createSignal<string | null>(null);

    const password = () => (getValue(resetForm, 'password') as string) ?? '';
    const confirmPassword = () => (getValue(resetForm, 'confirm_password') as string) ?? '';

    const validateConfirmPassword = (value: string) =>
        value !== password() ? intl.getMessage('form_error_password') : undefined;

    const validatePasswordLowercase = (value: string) =>
        value && !hasLowercase(value)
            ? intl.getMessage('password_requirements_lowercase')
            : undefined;

    const validatePasswordUppercase = (value: string) =>
        value && !hasUppercase(value)
            ? intl.getMessage('password_requirements_uppercase')
            : undefined;

    const validatePasswordSpecial = (value: string) =>
        value && !(hasAllowedAsciiOnly(value) && hasNumberOrSpecial(value))
            ? intl.getMessage('password_requirements_special')
            : undefined;

    const requirements = createMemo(() => {
        const pwd = password();
        const confirmPwd = confirmPassword();
        return {
            minLength: pwd.length > 0 && hasMinLength(pwd),
            allowedChars: pwd.length > 0 && hasAllowedAsciiOnly(pwd) && hasNumberOrSpecial(pwd),
            lowercase: pwd.length > 0 && hasLowercase(pwd),
            uppercase: pwd.length > 0 && hasUppercase(pwd),
            match: pwd.length > 0 && confirmPwd.length > 0 && pwd === confirmPwd,
        };
    });

    const handleBackToLogin = () => {
        window.location.assign(HTML_PAGES.LOGIN);
    };

    const handleSubmit = async (values: ResetFormValues) => {
        setProcessing(true);
        try {
            const result = await apiClient.resetPassword({
                name: values.username,
                recovery_code: values.recovery_code.trim(),
                new_password: values.password,
            });
            setRecoveryCode(result.recovery_code);
        } catch (error) {
            addErrorToast({ error: new Error(extractApiErrorMessage(error)) });
        } finally {
            setProcessing(false);
        }
    };

    const title = () =>
        intl.getMessage(recoveryCode() ? 'reset_password_success_title' : 'forgot_password');

    return (
        <AuthLayout title={title()}>
            <Show
                when={!recoveryCode()}
                fallback={
                    <div class={styles.listContainer}>
                        <p class={styles.listDesc}>
                            {intl.getMessage('reset_password_success_desc')}
                        </p>

                        <CopiedText text={recoveryCode() ?? ''} class={styles.recoveryCode} />

                        <div class={cn(theme.auth.footer, styles.successFooter)}>
                            <Button
                                class={theme.auth.footerButton}
                                variant="primary"
                                size="small"
                                onClick={handleBackToLogin}
                            >
                                {intl.getMessage('back_to_login')}
                            </Button>
                        </div>
                    </div>
                }
            >
                <Form onSubmit={handleSubmit}>
                    <div>
                        <p class={styles.listDesc}>
                            {intl.getMessage('forgot_password_page_desc')}
                        </p>

                        <div class={theme.auth.group}>
                            <Field name="username" validate={validateRequiredValue as any}>
                                {(field, fieldProps) => (
                                    <Input
                                        {...fieldProps}
                                        id="reset_username"
                                        type="text"
                                        value={(field.value as string) || ''}
                                        label={intl.getMessage('username_label')}
                                        placeholder={intl.getMessage('username_placeholder')}
                                        errorMessage={field.error as string}
                                        autocomplete="username"
                                        autocapitalize="none"
                                    />
                                )}
                            </Field>
                        </div>

                        <div class={theme.auth.group}>
                            <Field name="recovery_code" validate={validateRequiredValue as any}>
                                {(field, fieldProps) => (
                                    <Input
                                        {...fieldProps}
                                        id="reset_recovery_code"
                                        type="text"
                                        value={(field.value as string) || ''}
                                        label={intl.getMessage('recovery_code_label')}
                                        placeholder={intl.getMessage('recovery_code_placeholder')}
                                        errorMessage={field.error as string}
                                        autocomplete="one-time-code"
                                        autocapitalize="characters"
                                    />
                                )}
                            </Field>
                        </div>

                        <div class={theme.auth.group}>
                            <Field
                                name="password"
                                validate={
                                    [
                                        validateRequiredValue,
                                        validatePasswordLength,
                                        validatePasswordLowercase,
                                        validatePasswordUppercase,
                                        validatePasswordSpecial,
                                    ] as any
                                }
                            >
                                {(field, fieldProps) => (
                                    <PasswordInput
                                        {...fieldProps}
                                        id="reset_password"
                                        label={intl.getMessage('new_password_label')}
                                        placeholder={intl.getMessage('install_auth_password_enter')}
                                        autocomplete="new-password"
                                        value={(field.value as string) ?? ''}
                                        onChange={(value) =>
                                            setValue(resetForm, 'password', value, {
                                                shouldValidate: true,
                                            })
                                        }
                                        errorMessage={field.error as string}
                                    />
                                )}
                            </Field>
                        </div>

                        <PasswordRequirements
                            requirements={requirements()}
                            class={styles.requirements}
                        />

                        <div class={theme.auth.group}>
                            <Field
                                name="confirm_password"
                                validate={[validateRequiredValue, validateConfirmPassword] as any}
                            >
                                {(field, fieldProps) => (
                                    <PasswordInput
                                        {...fieldProps}
                                        id="reset_confirm_password"
                                        label={intl.getMessage('confirm_new_password_label')}
                                        placeholder={intl.getMessage('install_auth_confirm')}
                                        autocomplete="new-password"
                                        value={(field.value as string) ?? ''}
                                        onChange={(value) =>
                                            setValue(resetForm, 'confirm_password', value, {
                                                shouldValidate: true,
                                            })
                                        }
                                        errorMessage={field.error as string}
                                    />
                                )}
                            </Field>
                        </div>

                        <div class={theme.auth.footer}>
                            <div class={theme.auth.footerRow}>
                                <Button
                                    class={theme.auth.footerButton}
                                    id="reset_password_submit"
                                    type="submit"
                                    variant="primary"
                                    size="small"
                                    disabled={processing()}
                                >
                                    {intl.getMessage('reset_password_button')}
                                </Button>

                                <a href={HTML_PAGES.LOGIN} class={theme.auth.footerLink}>
                                    {intl.getMessage('back')}
                                </a>
                            </div>
                        </div>
                    </div>
                </Form>
            </Show>
        </AuthLayout>
    );
};
