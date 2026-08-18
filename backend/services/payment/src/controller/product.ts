// backend/services/payment/src/controller/product.controller.ts
import { Router, Request, Response } from "express";
import { ProductService } from "../service/product.service";
import { authenticate } from "../http/middleware";
import { environmentRouteMiddleware } from "@shared/middleware/environment.middleware";
import { Environment, PriceType } from "@shared/generated/prisma";

export class ProductController {
  public router: Router;

  constructor(private productService: ProductService) {
    this.router = Router();
    this.initializeRoutes();
  }

  private initializeRoutes(): void {
    for (const env of ["test", "live"] as const) {
      const route = `/v1/${env}`;
      this.router.get(
        `${route}/get-products`,
        environmentRouteMiddleware,
        authenticate,
        this.getProducts.bind(this),
      );
      this.router.post(
        `${route}/products`,
        environmentRouteMiddleware,
        authenticate,
        this.createProduct.bind(this),
      );
      this.router.get(
        `${route}/products/:id`,
        environmentRouteMiddleware,
        authenticate,
        this.getProduct.bind(this),
      );
      this.router.patch(
        `${route}/products/:id`,
        environmentRouteMiddleware,
        authenticate,
        this.updateProduct.bind(this),
      );
      this.router.post(
        `${route}/products/:id/archive`,
        environmentRouteMiddleware,
        authenticate,
        this.archiveProduct.bind(this),
      );
      this.router.post(
        `${route}/products/:id/prices`,
        environmentRouteMiddleware,
        authenticate,
        this.createPrice.bind(this),
      );
      this.router.post(
        `${route}/prices/:id/deactivate`,
        environmentRouteMiddleware,
        authenticate,
        this.deactivatePrice.bind(this),
      );
    }
  }

  private env(req: Request): Environment {
    if (req.pathEnvironment === "test") return Environment.TEST;

    if (req.pathEnvironment === "live") return Environment.LIVE;

    throw new Error("Request environment was not initialized");
  }

  private async getProducts(req: Request, res: Response) {
    if (!req.merchant)
      return res.status(403).json({ error: "Merchant access required" });
    try {
      const includeArchived = req.query.includeArchived === "true";
      const products = await this.productService.getProducts(
        req.merchant.id,
        this.env(req),
        includeArchived,
      );
      res.json({ success: true, data: products });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  private async createProduct(req: Request, res: Response) {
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
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  private async getProduct(req: Request, res: Response) {
    if (!req.merchant)
      return res.status(403).json({ error: "Merchant access required" });
    try {
      const product = await this.productService.getProduct(
        req.params.id,
        req.merchant.id,
        this.env(req),
      );
      res.json({ success: true, data: product });
    } catch (error: any) {
      res.status(404).json({ success: false, error: error.message });
    }
  }

  private async updateProduct(req: Request, res: Response) {
    if (!req.merchant)
      return res.status(403).json({ error: "Merchant access required" });
    try {
      const product = await this.productService.updateProduct(
        req.params.id,
        req.merchant.id,
        this.env(req),
        req.body,
      );
      res.json({ success: true, data: product });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  private async archiveProduct(req: Request, res: Response) {
    if (!req.merchant)
      return res.status(403).json({ error: "Merchant access required" });
    try {
      const product = await this.productService.archiveProduct(
        req.params.id,
        req.merchant.id,
        this.env(req),
      );
      res.json({ success: true, data: product });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  private async createPrice(req: Request, res: Response) {
    if (!req.merchant)
      return res.status(403).json({ error: "Merchant access required" });
    try {
      const { type, amount, currency, interval, trialPeriodDays, setupFee } =
        req.body;
      if (!type || !["ONE_TIME", "RECURRING"].includes(type)) {
        return res
          .status(400)
          .json({ error: "type must be ONE_TIME or RECURRING" });
      }
      const price = await this.productService.createPrice({
        productId: req.params.id,
        merchantId: req.merchant.id,
        environment: this.env(req),
        type: type as PriceType,
        amount,
        currency: currency || "EUR",
        interval,
        trialPeriodDays,
        setupFee,
      });
      res.status(201).json({ success: true, data: price });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  private async deactivatePrice(req: Request, res: Response) {
    if (!req.merchant)
      return res.status(403).json({ error: "Merchant access required" });
    try {
      const price = await this.productService.deactivatePrice(
        req.params.id,
        req.merchant.id,
      );
      res.json({ success: true, data: price });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }
}
