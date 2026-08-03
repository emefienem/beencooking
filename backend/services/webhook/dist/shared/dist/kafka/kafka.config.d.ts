export declare function getKafkaConfig(): {
    brokers: string[];
    ssl: {
        ca: string[];
    } | undefined;
    sasl: {
        mechanism: "scram-sha-256";
        username: string;
        password: string;
    } | undefined;
};
//# sourceMappingURL=kafka.config.d.ts.map