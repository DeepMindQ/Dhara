import {analyticsId} from "@/lib/analytics-policy";
import {indexingAllowed} from "@/lib/seo";
export async function getAnalyticsId(){
 if(!indexingAllowed())return "";
 const {getSettings}=await import("./settings");
 const s=await getSettings();return analyticsId(s.analyticsEnabled,s.analyticsMeasurementId,true);
}
