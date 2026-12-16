import type { CheckName } from "./checks.js";

export function hintFor(check: CheckName, timedOut: boolean): string {
  if (timedOut) {
    return "the command timed out. raise timeoutSec in shipcheck.config.json if it needs longer.";
  }
  switch (check) {
    case "build":
      return "the build failed. fix the first error in the output below, then build again.";
    case "test":
      return "a test failed. fix the failing case in the output below, then run the tests again.";
    case "lint":
      return "lint reported problems. fix the lines in the output below, then run lint again.";
    case "typecheck":
      return "the typecheck failed. fix the errors in the output below, then run it again.";
    case "audit":
      return "a dependency has an advisory at or above the threshold. upgrade or replace the packages listed below.";
    case "secrets":
      return "a token or key was found in the files. remove it from the file and load it from the environment instead.";
    case "repo":
      return "a readme or license is missing. add the missing file listed below.";
  }
}
