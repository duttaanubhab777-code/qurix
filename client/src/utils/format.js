export const formatDuration = (totalSeconds = 0) => {
    const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const rem = sec % 60;

    if (hrs > 0) {
        return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
};

export const formatDateIST = dateInput => {
    if (!dateInput) return "-";
    return new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    }).format(new Date(dateInput));
};

export const getErrorMessage = (err, fallback = "Something went wrong") => {
    const data = err?.response?.data;
    if (data?.errors?.length > 0) {
        return data.errors.map(e => e.message || e.field).join(" • ");
    }
    return data?.message || err?.message || fallback;
};
