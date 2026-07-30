"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DocumentService = void 0;
class DocumentService {
    constructor(shardRouter) {
        this.shardRouter = shardRouter;
    }
    async recordUpload(userId, merchantId, url, purpose) {
        return this.shardRouter.executeScoped(userId, (db) => db.merchantDocument.create({ data: { merchantId, url, purpose } }));
    }
}
exports.DocumentService = DocumentService;
