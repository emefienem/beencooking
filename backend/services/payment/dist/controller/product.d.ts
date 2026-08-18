import { Router } from "express";
import { ProductService } from "../service/product.service";
export declare class ProductController {
    private productService;
    router: Router;
    constructor(productService: ProductService);
    private initializeRoutes;
    private env;
    private getProducts;
    private createProduct;
    private getProduct;
    private updateProduct;
    private archiveProduct;
    private createPrice;
    private deactivatePrice;
}
