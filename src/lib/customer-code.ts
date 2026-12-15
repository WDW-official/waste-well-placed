import {
  Schema,
  model,
  models,
  type Model,
  type InferSchemaType,
} from "mongoose";

const schema = new Schema({
  challengeHash: { type: String, required: true, unique: true },
  email: { type: String, required: true },
  codeHash: { type: String, required: true },
  accountId: Schema.Types.ObjectId,
  sessionVersion: Number,
  attemptsLeft: { type: Number, default: 5 },
  expiresAt: { type: Date, required: true, expires: 0 },
});

export const CustomerCode: Model<InferSchemaType<typeof schema>> =
  (models.CustomerCode as Model<InferSchemaType<typeof schema>> | undefined) ||
  model("CustomerCode", schema);
