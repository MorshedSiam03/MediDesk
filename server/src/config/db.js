import mongoose from 'mongoose';

// strictQuery drops unknown fields from filters. Routes also coerce every user-supplied
// filter value to String/Number, so objects like { $gt: '' } can't be injected.
mongoose.set('strictQuery', true);

export async function connectDB(uri) {
  await mongoose.connect(uri);
  console.log('MongoDB connected');
}
