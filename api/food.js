import restaurants from "../lib/food-restaurants.js";
import orders from "../lib/food-orders.js";
export default function handler(req,res){
 const resource=String(req.query?.resource||"restaurants");
 return resource==="orders"?orders(req,res):restaurants(req,res);
}
