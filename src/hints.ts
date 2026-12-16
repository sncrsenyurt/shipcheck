import type { CheckName } from "./checks.js";

export function hintFor(check: CheckName, timedOut: boolean): string {
  if (timedOut) {
    return "the command timed out. raise timeoutSec in shipcheck.config.json if it needs longer.";
  }
  switch (check) {
    case "build":
      return "the build failed. run the command in this folder and fix the first error.";
    case "test":
      return "a test failed. run the test command and fix the failing case.";
    case "lint":
      return "the linter reported problems. run the lint command and fix the first ones.";
    case "typecheck":
      return "the typecheck failed. run the command and fix the reported errors.";
    case "audit":
      return "dependencies have advisories at or above the threshold. upgrade the packages named above.";
    case "secrets":
      return "a credential-like string is in the tree. remove it or load it from the environment.";
    case "repo":
      return "a release file is missing. add the file named above.";
  }
}
