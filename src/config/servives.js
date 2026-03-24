const fs = require("fs/promises");
const moment = require("moment");
const jwt = require("jsonwebtoken");
const { Config } = require("./config");

const logError = async (controller, message, res) => {
  // Append the log message to the file (create the file if it doesn't exist)
  try {
    const timestamp = moment().format("DD/MM/YY HH:mm:ss");
    const path = "./logs/" + controller + ".txt";
    const logMessage = "[" + timestamp + "]" + message + "\n\n";
    await fs.appendFile(path, logMessage);
  } catch (error) {
    console.error("Error writing to log file: ", error);
  }
  res.status(500).send("Internal server error!");
};


const isEmptyOrNull = (value) => {
  if (value === "" || value === null || value === undefined) {
    return true;
  }
  return false;
};

// const validate_token = () => {
//   return (req, res, next) => {
//     var authorization = req.headers.authorization;
//     var token_from_client = null;
//     if (authorization != null && authorization != "") {
//       token_from_client = authorization.split(" ");
//       token_from_client = token_from_client[1];
//     }
//     if (token_from_client == null) {
//       res.status(401).send({
//         message: "Unauthorized",
//       });
//     } else {
//       jwt.verify(
//         token_from_client,
//         Config.ACESS_TOKEN_KEY,
//         (error, result) => {
//           if (error) {
//             res.status(401).send({
//               message: "Unauthorized",
//               error: error,
//             });
//           } else {
//             req.user = result.data;
//             req.user_id = result.data.Id;
//             next();
//           }
//         }
//       );
//     }
//   };
// };

module.exports = { 
  logError, 
  isEmptyOrNull, 
  // validate_token, 
};
