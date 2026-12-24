import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(95);
Config.setOverwriteOutput(true);
Config.setDelayRenderTimeoutInMilliseconds(180000);
// ANGLE on Windows/macOS for reliable WebGL2; SwiftShader fallback if GPU unavailable
Config.setChromiumOpenGlRenderer(process.platform === "linux" ? "egl" : "angle");
