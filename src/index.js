// Stele prototype entry point (the docs builder).
const arg = process.argv[2];
if (arg === "--version") {
  console.log("Stele 0.1.0-proto");
} else {
  console.log("Stele: prototype ready");
}
