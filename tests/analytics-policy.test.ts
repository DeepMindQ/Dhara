import {expect,test} from "bun:test";
import {analyticsId,analyticsConsent} from "../src/lib/analytics-policy";
test("analytics requires release, owner approval and valid ID",()=>{expect(analyticsId(true,"G-ABCDE",true)).toBe("G-ABCDE");expect(analyticsId(false,"G-ABCDE",true)).toBe("");expect(analyticsId(true,"G-ABCDE",false)).toBe("");expect(analyticsId(true,"<script>",true)).toBe("");});
test("consent defaults to no permission",()=>{expect(analyticsConsent(null)).toBeNull();expect(analyticsConsent("unknown")).toBeNull();expect(analyticsConsent("reject")).toBe("reject");expect(analyticsConsent("accept")).toBe("accept");});
