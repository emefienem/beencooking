"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductController = void 0;
// backend/services/payment/src/controller/product.controller.ts
const express_1 = require("express");
const middleware_1 = require("../http/middleware");
const environment_middleware_1 = require("@shared/middleware/environment.middleware");
const prisma_1 = require("@shared/generated/prisma");
class ProductController {
    constructor(productService) {
        this.productService = productService;
        this.router = (0, express_1.Router)();
        this.initializeRoutes();
    }
    initializeRoutes() {
        for (const env of ["test", "live"]) {
            const route = `/v1/${env}`;
            this.router.get(`${route}/get-products`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getProducts.bind(this));
            this.router.post(`${route}/products`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.createProduct.bind(this));
            this.router.get(`${route}/products/:id`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getProduct.bind(this));
            this.router.patch(`${route}/products/:id`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.updateProduct.bind(this));
            this.router.post(`${route}/products/:id/archive`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.archiveProduct.bind(this));
            this.router.post(`${route}/products/:id/prices`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.createPrice.bind(this));
            this.router.post(`${route}/prices/:id/deactivate`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.deactivatePrice.bind(this));
        }
    }
    env(req) {
        if (req.pathEnvironment === "test")
            return prisma_1.Environment.TEST;
        if (req.pathEnvironment === "live")
            return prisma_1.Environment.LIVE;
        throw new Error("Request environment was not initialized");
    }
    async getProducts(req, res) {
        if (!req.merchant)
            return res.status(403).json({ error: "Merchant access required" });
        try {
            const includeArchived = req.query.includeArchived === "true";
            const products = await this.productService.getProducts(req.merchant.id, this.env(req), includeArchived);
            res.json({ success: true, data: products });
        }
        catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }
    async createProduct(req, res) {
        if (!req.merchant)
            return res.status(403).json({ error: "Merchant access required" });
        try {
            const { name, description, imageUrl } = req.body;
            const product = await this.productService.createProduct({
                merchantId: req.merchant.id,
                environment: this.env(req),
                name,
                description,
                imageUrl,
            });
            res.status(201).json({ success: true, data: product });
        }
        catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }
    async getProduct(req, res) {
        if (!req.merchant)
            return res.status(403).json({ error: "Merchant access required" });
        try {
            const product = await this.productService.getProduct(req.params.id, req.merchant.id, this.env(req));
            res.json({ success: true, data: product });
        }
        catch (error) {
            res.status(404).json({ success: false, error: error.message });
        }
    }
    async updateProduct(req, res) {
        if (!req.merchant)
            return res.status(403).json({ error: "Merchant access required" });
        try {
            const product = await this.productService.updateProduct(req.params.id, req.merchant.id, this.env(req), req.body);
            res.json({ success: true, data: product });
        }
        catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }
    async archiveProduct(req, res) {
        if (!req.merchant)
            return res.status(403).json({ error: "Merchant access required" });
        try {
            const product = await this.productService.archiveProduct(req.params.id, req.merchant.id, this.env(req));
            res.json({ success: true, data: product });
        }
        catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }
    async createPrice(req, res) {
        if (!req.merchant)
            return res.status(403).json({ error: "Merchant access required" });
        try {
            const { type, amount, currency, interval, trialPeriodDays, setupFee } = req.body;
            if (!type || !["ONE_TIME", "RECURRING"].includes(type)) {
                return res
                    .status(400)
                    .json({ error: "type must be ONE_TIME or RECURRING" });
            }
            const price = await this.productService.createPrice({
                productId: req.params.id,
                merchantId: req.merchant.id,
                environment: this.env(req),
                type: type,
                amount,
                currency: currency || "EUR",
                interval,
                trialPeriodDays,
                setupFee,
            });
            res.status(201).json({ success: true, data: price });
        }
        catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }
    async deactivatePrice(req, res) {
        if (!req.merchant)
            return res.status(403).json({ error: "Merchant access required" });
        try {
            const price = await this.productService.deactivatePrice(req.params.id, req.merchant.id);
            res.json({ success: true, data: price });
        }
        catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }
}
exports.ProductController = ProductController;
