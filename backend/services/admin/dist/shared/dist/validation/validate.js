"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validate = validate;
// export interface ValidatedRequest extends Request {
//   validated?: any; // you can type this more strictly
// }
function validate(schema) {
    return async (req, res, next) => {
        try {
            const dataToValidate = req.method === "GET" ? req.query : req.body;
            const result = await schema.safeParseAsync(dataToValidate);
            if (!result.success) {
                return res.status(400).json({
                    error: "Validation failed",
                    details: result.error.issues.map((err) => ({
                        field: err.path.join("."),
                        message: err.message,
                    })),
                });
            }
            // Attach validated data instead of overwriting
            req.validated = result.data;
            next();
        }
        catch (error) {
            console.error("Validation middleware error:", error);
            return res.status(500).json({ error: "Validation error" });
        }
    };
}
