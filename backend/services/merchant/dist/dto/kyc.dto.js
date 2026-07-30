"use strict";
// backend/services/merchant/src/dto/kyc.dto.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.KYCValidationError = void 0;
exports.validateAndNormalizeKYCSubmission = validateAndNormalizeKYCSubmission;
class KYCValidationError extends Error {
    constructor(errors) {
        super(`KYC validation failed: ${errors.join("; ")}`);
        this.errors = errors;
        this.name = "KYCValidationError";
    }
}
exports.KYCValidationError = KYCValidationError;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_OWNER_AGE = 18;
function isNonEmptyString(v) {
    return typeof v === "string" && v.trim().length > 0;
}
function isValidUrl(v) {
    if (!isNonEmptyString(v))
        return false;
    try {
        new URL(v);
        return true;
    }
    catch {
        return false;
    }
}
function validateAndNormalizeKYCSubmission(body) {
    const errors = [];
    const requiredStrings = [
        "businessRegistrationNumber",
        "businessType",
        "ownerFirstName",
        "ownerLastName",
        "ownerEmail",
        "ownerPhone",
        "ownerDateOfBirth",
        "ownerIdNumber",
        "businessDescription",
    ];
    for (const field of requiredStrings) {
        if (!isNonEmptyString(body?.[field])) {
            errors.push(`${field} is required`);
        }
    }
    if (isNonEmptyString(body?.ownerEmail) &&
        !EMAIL_REGEX.test(body.ownerEmail)) {
        errors.push("ownerEmail is not a valid email address");
    }
    let dob = null;
    if (isNonEmptyString(body?.ownerDateOfBirth)) {
        dob = new Date(body.ownerDateOfBirth);
        if (isNaN(dob.getTime())) {
            errors.push("ownerDateOfBirth is not a valid date");
            dob = null;
        }
        else {
            const ageYears = (Date.now() - dob.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
            if (ageYears < MIN_OWNER_AGE) {
                errors.push(`Owner must be at least ${MIN_OWNER_AGE} years old`);
            }
        }
    }
    const addr = body?.businessAddress;
    if (!addr || typeof addr !== "object") {
        errors.push("businessAddress is required");
    }
    else {
        for (const f of ["line1", "city", "postalCode", "country"]) {
            if (!isNonEmptyString(addr[f]))
                errors.push(`businessAddress.${f} is required`);
        }
    }
    const docs = body?.documents;
    if (!docs || typeof docs !== "object") {
        errors.push("documents are required");
    }
    else {
        for (const f of [
            "identityDocument",
            "proofOfAddress",
            "businessRegistrationCertificate",
        ]) {
            if (!isValidUrl(docs[f])) {
                errors.push(`documents.${f} must be a valid URL`);
            }
        }
    }
    const bank = body?.bankAccount;
    if (!bank || typeof bank !== "object") {
        errors.push("bankAccount is required");
    }
    else {
        for (const f of ["accountHolderName", "accountNumber", "bankName"]) {
            if (!isNonEmptyString(bank[f]))
                errors.push(`bankAccount.${f} is required`);
        }
    }
    if (body?.monthlyVolume !== undefined) {
        if (typeof body.monthlyVolume !== "number" || body.monthlyVolume < 0) {
            errors.push("monthlyVolume must be a non-negative number");
        }
    }
    if (body?.averageTransactionSize !== undefined) {
        if (typeof body.averageTransactionSize !== "number" ||
            body.averageTransactionSize < 0) {
            errors.push("averageTransactionSize must be a non-negative number");
        }
    }
    if (body?.website !== undefined &&
        body.website !== "" &&
        !isValidUrl(body.website)) {
        errors.push("website must be a valid URL");
    }
    if (errors.length > 0) {
        throw new KYCValidationError(errors);
    }
    return {
        businessRegistrationNumber: body.businessRegistrationNumber.trim(),
        businessType: body.businessType.trim(),
        businessAddress: JSON.stringify(addr),
        ownerFirstName: body.ownerFirstName.trim(),
        ownerLastName: body.ownerLastName.trim(),
        ownerEmail: body.ownerEmail.trim().toLowerCase(),
        ownerPhone: body.ownerPhone.trim(),
        ownerDateOfBirth: dob,
        ownerIdNumber: body.ownerIdNumber.trim(),
        documents: JSON.stringify(docs),
        bankAccount: JSON.stringify(bank),
        website: body.website ? body.website.trim() : undefined,
        monthlyVolume: body.monthlyVolume,
        averageTransactionSize: body.averageTransactionSize,
        businessDescription: body.businessDescription.trim(),
    };
}
