#!/usr/bin/env node
import { smokeCheck } from "reviewradar-core";

const result = smokeCheck();
console.log(result.message);
