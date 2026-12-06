/**
 * Api.makeRequest throws `Error("${url} | ${responseBody} | ${status}")` on a
 * non-OK response. This pulls the server's actual error text back out of
 * that composite message for display in a form.
 */
export const extractApiErrorMessage = (error: unknown): string => {
    const message = error instanceof Error ? error.message : String(error);
    const parts = message.split(' | ');

    return parts.length >= 3 ? parts.slice(1, -1).join(' | ').trim() : message;
};
