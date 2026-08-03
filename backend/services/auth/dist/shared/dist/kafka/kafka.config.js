"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getKafkaConfig = getKafkaConfig;
function getKafkaConfig() {
    return {
        brokers: (process.env.KAFKA_BROKERS || "localhost:9092").split(","),
        ssl: process.env.KAFKA_CA_CERT
            ? {
                ca: [process.env.KAFKA_CA_CERT.replace(/\\n/g, "\n")],
            }
            : undefined,
        sasl: process.env.KAFKA_USERNAME
            ? {
                mechanism: "scram-sha-256",
                username: process.env.KAFKA_USERNAME,
                password: process.env.KAFKA_PASSWORD,
            }
            : undefined,
    };
}
